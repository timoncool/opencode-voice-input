use clap::{CommandFactory, Parser, Subcommand};
use std::sync::Arc;

#[derive(Parser)]
#[command(
    name = "opencode-voice-input-core",
    version,
    about = "Local voice dictation core for OpenCode (TinyASR / Speech Studio GigaAM, Hex-compatible local API)"
)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
    /// Run the local dictation daemon; OpenCode Desktop finds it through hex/local-api.json in the user data directory
    Serve,
    /// Print the effective configuration and paths
    PrintConfig,
    /// Manage speech models
    Models {
        #[command(subcommand)]
        command: ModelsCommand,
    },
}

#[derive(Subcommand)]
enum ModelsCommand {
    /// Show installed models
    List,
    /// Download the model pack from Hugging Face (TelegramMessenger/TinyASR)
    Install,
}

fn main() {
    let cli = Cli::parse();
    match run(cli) {
        Ok(()) => {}
        Err(error) => {
            eprintln!("[ERROR] {error:#}");
            std::process::exit(1);
        }
    }
}

/// The packs for the configured languages.
fn plan(cfg: &opencode_voice_input_core::config::Config) -> anyhow::Result<Vec<opencode_voice_input_core::languages::Pack>> {
    let system: Vec<String> = sys_locale::get_locales().collect();
    opencode_voice_input_core::languages::plan(&cfg.language, &cfg.tinyasr.pack, &system).map_err(anyhow::Error::msg)
}

fn build_engine(cfg: &opencode_voice_input_core::config::Config) -> anyhow::Result<Arc<dyn opencode_voice_input_core::engine::Engine>> {
    use opencode_voice_input_core::config;
    use opencode_voice_input_core::engine;
    use opencode_voice_input_core::models;
    match cfg.engine.as_str() {
        "tinyasr" => {
            let dir = config::models_dir();
            let language_id = models::language_id_path(&dir);
            let mut packs = Vec::new();
            for pack in plan(cfg)? {
                let paths = models::model_paths(&dir, &pack.name);
                if !paths.asr.is_file() || !paths.vad.is_file() {
                    anyhow::bail!(
                        "tinyasr model `{}` is not installed in {} — run: opencode-voice-input-core models install",
                        pack.name,
                        dir.display()
                    );
                }
                packs.push((paths, pack.languages));
            }
            let engine = engine::tiny::TinyAsrEngine::new(&packs, &language_id)?;
            Ok(Arc::new(engine))
        }
        "speech-studio" => Ok(Arc::new(engine::speech_studio::SpeechStudioEngine::new(
            cfg.speech_studio.url.clone(),
        ))),
        other => anyhow::bail!("unknown engine `{other}` in config (use \"tinyasr\" or \"speech-studio\")"),
    }
}

/// Ctrl+C, or SIGTERM on Unix, so that `kill` also removes the endpoint file.
async fn stop_signal() {
    #[cfg(unix)]
    if let Ok(mut term) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = term.recv() => {}
        }
        return;
    }
    let _ = tokio::signal::ctrl_c().await;
}

fn run(cli: Cli) -> anyhow::Result<()> {
    use opencode_voice_input_core::{api, config, models};
    let Some(command) = cli.command else {
        Cli::command().print_help()?;
        println!();
        return Ok(());
    };
    match command {
        Command::Serve => {
            let cfg = config::load_or_create()?;
            let engine = build_engine(&cfg)?;
            let token = uuid::Uuid::new_v4().simple().to_string();
            let state = api::ApiState::new(engine, token.clone());
            let endpoint = config::endpoint_path();
            let runtime = tokio::runtime::Builder::new_multi_thread().enable_all().build()?;
            runtime.block_on(async move {
                let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await?;
                let port = listener.local_addr()?.port();
                api::write_endpoint(&endpoint, port, &token)?;
                state.spawn_watchdog();
                let clients = state.clone();
                // Not an argument: a core that is already installed would refuse to start with one it does not know.
                let idle_exit = std::env::var("OVI_IDLE_EXIT").ok().and_then(|seconds| seconds.parse().ok());
                eprintln!(
                    "[OK] opencode-voice-input core listening on 127.0.0.1:{port} -> {}",
                    endpoint.display()
                );
                let served = axum::serve(listener, api::router(state))
                    .with_graceful_shutdown(async move {
                        let idle = async {
                            match idle_exit {
                                Some(seconds) => clients.idle(std::time::Duration::from_secs(seconds)).await,
                                None => std::future::pending().await,
                            }
                        };
                        tokio::select! {
                            _ = stop_signal() => {}
                            _ = idle => {}
                        }
                    })
                    .await;
                api::remove_endpoint(&endpoint, &token);
                served?;
                Ok::<(), anyhow::Error>(())
            })
        }
        Command::PrintConfig => {
            let cfg = config::load_or_create()?;
            println!("{}", serde_json::to_string_pretty(&cfg)?);
            for pack in plan(&cfg)? {
                println!("pack: {} ({})", pack.name, pack.languages.join(", "));
            }
            println!("config: {}", config::config_path().display());
            println!("models: {}", config::models_dir().display());
            println!("endpoint: {}", config::endpoint_path().display());
            Ok(())
        }
        Command::Models { command } => {
            let cfg = config::load_or_create()?;
            let dir = config::models_dir();
            let packs = plan(&cfg)?;
            let language_id = models::language_id_path(&dir);
            let state = |path: &std::path::Path| if path.is_file() { "installed" } else { "missing" };
            match command {
                ModelsCommand::List => {
                    println!("models dir: {}", dir.display());
                    for pack in &packs {
                        let paths = models::model_paths(&dir, &pack.name);
                        println!("pack: {} ({})", pack.name, pack.languages.join(", "));
                        println!("asr: {} ({})", paths.asr.display(), state(&paths.asr));
                        println!("vad: {} ({})", paths.vad.display(), state(&paths.vad));
                    }
                    if packs.len() > 1 {
                        println!("language id: {} ({})", language_id.display(), state(&language_id));
                    }
                    Ok(())
                }
                ModelsCommand::Install => {
                    for pack in &packs {
                        eprintln!("downloading tinyasr pack `{}`...", pack.name);
                        let installed = models::install(&dir, &pack.name)?;
                        println!("asr: {}", installed.asr.display());
                        println!("vad: {}", installed.vad.display());
                    }
                    if packs.len() > 1 {
                        models::install_language_id(&dir)?;
                        println!("language id: {}", language_id.display());
                    }
                    Ok(())
                }
            }
        }
    }
}
