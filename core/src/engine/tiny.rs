use super::{Dictation, Engine, Job, Partial, mark_ready};
use crate::capture;
use crate::languages::{primary, variant};
use crate::models::ModelPaths;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tinyasr::{Event, Files, Models, Options, Session, Word, lid};

/// Speech needed to tell the language, in 16 kHz samples.
const LANGUAGE_ID_SPEECH: usize = 16_000;
/// How often to look for that speech, and how much audio to keep while there is none.
const LANGUAGE_ID_STEP: usize = 4_000;
const LANGUAGE_ID_WINDOW: usize = 160_000;

struct Pack {
    models: Models,
    languages: Vec<String>,
}

/// TinyASR's `Models` is used by one dictation session at a time: the HTTP layer
/// allows one active dictation, and `serial` keeps a cancelled dictation thread
/// that is still finishing from overlapping with the next one.
struct Recognizer {
    packs: Vec<Pack>,
    /// Only with several packs: the languages within one are told apart by the pack itself.
    language_id: Option<lid::Model>,
}
unsafe impl Send for Recognizer {}
unsafe impl Sync for Recognizer {}

pub struct TinyAsrEngine {
    recognizer: Arc<Recognizer>,
    serial: Arc<Mutex<()>>,
}

fn read(path: &Path) -> anyhow::Result<Vec<u8>> {
    std::fs::read(path).map_err(|e| anyhow::anyhow!("cannot read model {}: {e}", path.display()))
}

impl TinyAsrEngine {
    /// `packs`: each pack's files with the languages to recognize in it.
    pub fn new(packs: &[(ModelPaths, Vec<String>)], language_id: &Path) -> anyhow::Result<Self> {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get().min(16))
            .unwrap_or(4);
        let mut loaded = Vec::new();
        for (paths, wanted) in packs {
            let mut models = Models::load(Files { asr: &read(&paths.asr)?, vad: &read(&paths.vad)? })
                .map_err(|e| anyhow::anyhow!("tinyasr: {e}"))?;
            models.set_threads(threads);
            let available = models.langs();
            let mut languages: Vec<String> = Vec::new();
            for language in wanted {
                let code = variant(language, &available).ok_or_else(|| {
                    anyhow::anyhow!("tinyasr model has no language `{language}` (available: {})", available.join(", "))
                })?;
                if !languages.iter().any(|l| l == code) {
                    languages.push(code.to_string());
                }
            }
            loaded.push(Pack { models, languages });
        }
        let language_id = match packs {
            [_] => None,
            _ => {
                let mut model = lid::Model::from_bytes(&read(language_id)?).map_err(|e| anyhow::anyhow!("tinylid: {e}"))?;
                model.set_vad(&read(&packs[0].0.vad)?).map_err(|e| anyhow::anyhow!("tinylid: {e}"))?;
                Some(model)
            }
        };
        Ok(Self {
            recognizer: Arc::new(Recognizer { packs: loaded, language_id }),
            serial: Arc::new(Mutex::new(())),
        })
    }
}

impl Engine for TinyAsrEngine {
    fn name(&self) -> &'static str {
        "tinyasr"
    }

    fn supports_partials(&self) -> bool {
        true
    }

    fn start(&self) -> Result<Box<dyn Dictation>, String> {
        let recognizer = self.recognizer.clone();
        let serial = self.serial.clone();
        Job::spawn(move |partial: Arc<Mutex<Partial>>, stop: &std::sync::mpsc::Receiver<()>| {
            run_dictation(&recognizer, &serial, &partial, stop)
        })
    }
}

impl Recognizer {
    /// The pack for the language of `audio`; None when more speech is needed.
    fn pick(&self, audio: &[f32], finished: bool) -> Option<&Pack> {
        let Some(model) = &self.language_id else {
            return self.packs.first();
        };
        let speech = model.speech(audio).unwrap_or_default();
        if !finished && speech.len() < LANGUAGE_ID_SPEECH && (speech.is_empty() || audio.len() < LANGUAGE_ID_WINDOW) {
            return None;
        }
        let scores = model.predict(&speech, lid::Mode::Fast);
        let score = |pack: &Pack| {
            let codes = model.languages().iter().zip(&scores);
            codes
                .filter(|(code, _)| pack.languages.iter().any(|l| primary(l) == primary(code)))
                .map(|(_, score)| *score)
                .fold(0.0, f32::max)
        };
        self.packs.iter().max_by(|a, b| score(a).total_cmp(&score(b)))
    }
}

fn join_words(words: &[Word]) -> String {
    let mut out = String::new();
    for (i, w) in words.iter().enumerate() {
        if i > 0 && !w.join && !out.is_empty() {
            out.push(' ');
        }
        out.push_str(&w.text);
    }
    out
}

fn apply_events(events: Vec<Event>, committed: &mut Vec<Word>, tentative: &mut String) {
    for event in events {
        match event {
            Event::Commit(words) => committed.extend(words),
            Event::Replace(words) => *committed = words,
            Event::Partial { open, tail } => {
                let mut all = open;
                all.extend(tail);
                *tentative = join_words(&all);
            }
            _ => {}
        }
    }
}

/// A recognition session with the text it has given so far.
struct Transcript<'m> {
    session: Session<'m>,
    chunk_samples: usize,
    pending: Vec<f32>,
    committed: Vec<Word>,
    tentative: String,
}

impl<'m> Transcript<'m> {
    fn new(pack: &'m Pack) -> Self {
        let started = std::time::Instant::now();
        let languages: Vec<&str> = pack.languages.iter().map(String::as_str).collect();
        let mut options = Options::default();
        options.start_lang = languages[0].to_string();
        options.clock = Some(Box::new(move || started.elapsed().as_secs_f64()));
        Self {
            session: Session::new(&pack.models, &languages, options),
            chunk_samples: ((pack.models.chunk_ms() as usize) * 16).max(1600),
            pending: Vec::new(),
            committed: Vec::new(),
            tentative: String::new(),
        }
    }

    fn push(&mut self, samples: &[f32]) {
        self.pending.extend_from_slice(samples);
        while self.pending.len() >= self.chunk_samples {
            let rest = self.pending.split_off(self.chunk_samples);
            let chunk = std::mem::replace(&mut self.pending, rest);
            apply_events(self.session.push(&chunk), &mut self.committed, &mut self.tentative);
        }
    }

    fn finish(mut self) -> String {
        apply_events(self.session.push(&self.pending), &mut self.committed, &mut self.tentative);
        apply_events(self.session.finish(), &mut self.committed, &mut self.tentative);
        join_words(&self.committed)
    }
}

fn run_dictation(
    recognizer: &Recognizer,
    serial: &Mutex<()>,
    partial: &Mutex<Partial>,
    stop: &std::sync::mpsc::Receiver<()>,
) -> Result<String, String> {
    let _serial = serial.lock().unwrap_or_else(|e| e.into_inner());
    // Sound heard before the language is known; the transcript starts with it.
    let mut heard: Vec<f32> = Vec::new();
    let mut next_pick = 0;
    let mut transcript: Option<Transcript> = None;
    let capture = capture::start()?;
    loop {
        match capture.rx.recv_timeout(Duration::from_millis(20)) {
            Ok(chunk) => {
                mark_ready(partial, &chunk);
                if let Some(transcript) = &mut transcript {
                    transcript.push(&chunk);
                    let mut partial = partial.lock().unwrap_or_else(|e| e.into_inner());
                    partial.stable = join_words(&transcript.committed);
                    partial.tentative = transcript.tentative.clone();
                } else {
                    heard.extend_from_slice(&chunk);
                    if heard.len() >= next_pick {
                        if let Some(pack) = recognizer.pick(&heard, false) {
                            transcript.insert(Transcript::new(pack)).push(&std::mem::take(&mut heard));
                        } else if heard.len() >= LANGUAGE_ID_WINDOW {
                            heard.drain(..heard.len() - LANGUAGE_ID_SPEECH);
                        }
                        next_pick = heard.len() + LANGUAGE_ID_STEP;
                    }
                }
            }
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
        }
        if stop.try_recv().is_ok() {
            break;
        }
    }
    drop(capture);
    let mut transcript = match transcript {
        Some(transcript) => transcript,
        None => Transcript::new(recognizer.pick(&heard, true).ok_or("no speech model is loaded")?),
    };
    transcript.push(&heard);
    Ok(transcript.finish())
}
