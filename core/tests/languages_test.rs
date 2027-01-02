use opencode_voice_input_core::languages::{Pack, plan, variant};

fn packs(setting: &str, system: &[&str]) -> Vec<(String, String)> {
    let system: Vec<String> = system.iter().map(|s| s.to_string()).collect();
    let packs = plan(setting, "en-ru-uk", &system).unwrap();
    packs.into_iter().map(|Pack { name, languages }| (name, languages.join(","))).collect()
}

fn expect(setting: &str, system: &[&str], expected: &[(&str, &str)]) {
    let expected: Vec<_> = expected.iter().map(|(p, l)| (p.to_string(), l.to_string())).collect();
    assert_eq!(packs(setting, system), expected, "{setting} with {system:?}");
}

#[test]
fn auto_is_english_and_the_system_languages() {
    expect("auto", &["en-US"], &[("en-ru-uk", "en-us")]);
    expect("auto", &["ru-PH", "en-PH"], &[("en-ru-uk", "ru-ph,en-ph")]);
    expect("auto", &["es-ES"], &[("en-es-it-pt", "es-es,en")]);
    expect("auto", &["de_DE.UTF-8"], &[("en-ru-uk", "en"), ("fr-de", "de-de")]);
    expect("auto", &["nb-NO"], &[("en-ru-uk", "en"), ("nl-sv-no-da-is-af", "nb-no")]);
    expect("auto", &["C", "xx-XX"], &[("en-ru-uk", "en")]);
    expect("auto", &[], &[("en-ru-uk", "en")]);
}

#[test]
fn auto_takes_one_of_russian_and_ukrainian() {
    expect("auto", &["uk-UA", "ru-UA"], &[("en-ru-uk", "uk-ua,en")]);
    expect("auto", &["ru-RU", "uk-UA"], &[("en-ru-uk", "ru-ru,en")]);
}

#[test]
fn listed_languages_are_added_or_used_alone() {
    expect("auto,de", &["ru-RU"], &[("en-ru-uk", "ru-ru,en"), ("fr-de", "de")]);
    expect("ru", &["en-US"], &[("en-ru-uk", "ru")]);
    expect("ru, uk", &[], &[("en-ru-uk", "ru,uk")]);
}

#[test]
fn unknown_languages_and_packs() {
    assert!(plan("xx", "en-ru-uk", &[]).unwrap_err().contains("xx"));
    assert!(plan(" ", "en-ru-uk", &[]).is_err());
    let own = plan("en", "my-own-pack", &[]).unwrap();
    assert_eq!(own, [Pack { name: "my-own-pack".into(), languages: vec!["en".into()] }]);
}

#[test]
fn a_language_can_have_variants_in_its_pack() {
    let chinese = ["zh-Hans", "zh-Hant"];
    assert_eq!(variant("zh-hant-tw", &chinese), Some("zh-Hant"));
    assert_eq!(variant("zh-cn", &chinese), Some("zh-Hans"));
    assert_eq!(variant("ar-ma", &["ar", "ar-Gulf", "ar-MA"]), Some("ar-MA"));
    assert_eq!(variant("ar-eg", &["ar", "ar-Gulf", "ar-MA"]), Some("ar"));
    assert_eq!(variant("nb-no", &["nl", "no-Bokm\u{e5}l", "no-Nynorsk"]), Some("no-Bokm\u{e5}l"));
    assert_eq!(variant("fr", &chinese), None);
}
