use anyhow::{Context, Result, anyhow};
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModelPaths {
    pub asr: PathBuf,
    pub vad: PathBuf,
}

pub fn model_paths(dir: &Path, pack: &str) -> ModelPaths {
    ModelPaths {
        asr: dir.join(format!("{pack}.tzf")),
        vad: dir.join("silero_vad.onnx"),
    }
}

pub fn gunzip_bytes(data: &[u8]) -> Result<Vec<u8>> {
    use std::io::Read;
    let mut decoder = flate2::read::GzDecoder::new(data);
    let mut out = Vec::new();
    decoder.read_to_end(&mut out).context("not a valid gzip stream")?;
    Ok(out)
}

pub fn url_for(file: &str) -> String {
    format!("https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/{file}")
}

pub fn fetch_url(url: &str) -> Result<Vec<u8>> {
    let resp = ureq::get(url).call().map_err(|e| anyhow!("cannot download {url}: {e}"))?;
    let mut buf = Vec::new();
    use std::io::Read;
    resp.into_reader().read_to_end(&mut buf).with_context(|| format!("cannot read {url}"))?;
    Ok(buf)
}

pub fn install_with(dir: &Path, pack: &str, fetch: impl Fn(&str) -> Result<Vec<u8>>) -> Result<ModelPaths> {
    let paths = model_paths(dir, pack);
    if paths.asr.is_file() && paths.vad.is_file() {
        return Ok(paths);
    }
    std::fs::create_dir_all(dir).with_context(|| format!("cannot create models dir {}", dir.display()))?;
    if !paths.asr.is_file() {
        let url = url_for(&format!("{pack}.tzf.gz"));
        let gz = fetch(&url)?;
        let raw = gunzip_bytes(&gz).with_context(|| format!("bad gzip from {url}"))?;
        std::fs::write(&paths.asr, raw).with_context(|| format!("cannot write {}", paths.asr.display()))?;
    }
    if !paths.vad.is_file() {
        let url = url_for("silero_vad.onnx.gz");
        let gz = fetch(&url)?;
        let raw = gunzip_bytes(&gz).with_context(|| format!("bad gzip from {url}"))?;
        std::fs::write(&paths.vad, raw).with_context(|| format!("cannot write {}", paths.vad.display()))?;
    }
    Ok(paths)
}

pub fn install(dir: &Path, pack: &str) -> Result<ModelPaths> {
    install_with(dir, pack, fetch_url)
}
