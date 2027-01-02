//! Which TinyASR packs the configured languages need.

/// The packs on Hugging Face. Of equally good ones the first wins, so those with English come first.
const PACKS: &[&str] = &[
    "en-ru-uk", "en-es-it-pt", "en-fa", "en-km", "am", "ar", "be", "bg-sr-hr-bs-sl-mk", "bn", "el", "fa", "fr-de",
    "gu-bn-pa-si-or-as", "he", "hi-mr-ur", "hu-fi-et", "id-ms", "ja", "ka-hy", "kk-ky", "ko", "ku", "lt-lv", "mn", "my",
    "nl-sv-no-da-is-af", "pl-cs-sk", "ro-sq", "ta-te-kn-ml", "tg", "th-lo", "tk", "tr-az", "tt-ba", "uz", "vi", "yue",
    "zh",
];

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Pack {
    pub name: String,
    pub languages: Vec<String>,
}

/// `de_AT.UTF-8` is `de-at`.
fn normal(code: &str) -> String {
    code.trim().split('.').next().unwrap_or_default().replace('_', "-").to_lowercase()
}

/// `de-AT` is `de`; both written forms of Norwegian are `no`.
pub fn primary(code: &str) -> String {
    let code = code.split('-').next().unwrap_or_default().to_lowercase();
    if code == "nb" || code == "nn" { "no".into() } else { code }
}

/// The code for `language` among those of a pack, which can have `zh-Hans` and `zh-Hant`. The closest one wins.
pub fn variant<'a>(language: &str, codes: &[&'a str]) -> Option<&'a str> {
    let closeness = |code: &str| if language.starts_with(&code.to_lowercase()) { code.len() } else { 0 };
    let same = codes.iter().copied().filter(|code| primary(code) == primary(language));
    same.min_by_key(|code| std::cmp::Reverse(closeness(code)))
}

fn has(pack: &str, language: &str) -> bool {
    pack.split('-').any(|l| l == primary(language))
}

/// The languages in `setting`, where `auto` stands for the system's languages and English.
fn expand(setting: &str, system: &[String]) -> Vec<String> {
    let mut languages: Vec<String> = Vec::new();
    for item in setting.split(',').map(normal).filter(|item| !item.is_empty()) {
        if item != "auto" {
            languages.push(item);
            continue;
        }
        for language in system.iter().map(|l| normal(l)).chain(["en".into()]) {
            // TinyASR confuses Russian with Ukrainian, so only the preferred one is taken.
            let taken = languages.iter().any(|l| match (primary(l).as_str(), primary(&language).as_str()) {
                ("ru", "uk") | ("uk", "ru") => true,
                (a, b) => a == b,
            });
            if !taken && PACKS.iter().any(|p| has(p, &language)) {
                languages.push(language);
            }
        }
    }
    languages
}

/// The fewest packs that cover the languages of `setting`; `preferred` is the pack named in the config.
pub fn plan(setting: &str, preferred: &str, system: &[String]) -> Result<Vec<Pack>, String> {
    let mut left = expand(setting, system);
    if left.is_empty() {
        return Err("`language` is empty in the config".into());
    }
    if !PACKS.contains(&preferred) {
        return Ok(vec![Pack { name: preferred.into(), languages: left }]);
    }
    let mut packs = Vec::new();
    while !left.is_empty() {
        let mut best = preferred;
        for pack in PACKS {
            let covers = |p: &str| left.iter().filter(|l| has(p, l)).count();
            if covers(pack) > covers(best) {
                best = pack;
            }
        }
        let (languages, rest): (Vec<_>, Vec<_>) = left.into_iter().partition(|l| has(best, l));
        if languages.is_empty() {
            return Err(format!("TinyASR has no language `{}`", rest[0]));
        }
        packs.push(Pack { name: best.into(), languages });
        left = rest;
    }
    Ok(packs)
}
