use opencode_voice_input_core::models;
use std::io::Write;

#[test]
fn model_paths_point_to_pack_and_vad() {
    let dir = std::path::Path::new(r"C:\models");
    let paths = models::model_paths(dir, "en-ru-uk");
    assert_eq!(paths.asr, dir.join("en-ru-uk.tzf"));
    assert_eq!(paths.vad, dir.join("silero_vad.onnx"));
}

#[test]
fn gunzip_bytes_roundtrip() {
    let mut encoder = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    encoder.write_all(b"hello govor").unwrap();
    let gz = encoder.finish().unwrap();
    assert_eq!(models::gunzip_bytes(&gz).unwrap(), b"hello govor");
    assert!(models::gunzip_bytes(b"not gzip").is_err());
}

#[test]
fn install_with_skips_fetch_when_files_exist() {
    let dir = std::env::temp_dir().join(format!("ovi-models-test-{}", uuid::Uuid::new_v4().simple()));
    std::fs::create_dir_all(&dir).unwrap();
    let paths = models::model_paths(&dir, "en-ru-uk");
    std::fs::write(&paths.asr, b"asr").unwrap();
    std::fs::write(&paths.vad, b"vad").unwrap();

    let result = models::install_with(&dir, "en-ru-uk", |url| panic!("must not fetch {url}")).unwrap();
    assert_eq!(result.asr, paths.asr);
    let _ = std::fs::remove_dir_all(&dir);
}
