//! `tgg-hsd` WASM module for validating `.dat`/`.usd` archives and running
//! clean-room MEP-1 cosmetic-safety verification in both Cloudflare Workers
//! (`packages/queue`) and the browser upload form (`packages/web`).
//!
//! Every export takes and returns plain numbers, so a host can instantiate the
//! module directly with no extra JS glue imports, stream a DAT straight into
//! linear memory, and drop the instance afterwards.
//!
//! - [`validate_input`]: parses `INPUT`; on `false`, `MESSAGE` holds the parse error.
//! - [`classify_input`]: parses `INPUT` and classifies it against the bundled
//!   clean-room NTSC 1.02 MEP-1 fingerprint table. On `false`, `MESSAGE` holds
//!   the parse error. On `true`, `MESSAGE` holds a UTF-8 JSON object:
//!   `{"status":"cosmetic"|"gameplay"|"unclassified","reason":string|null,"path":string|null,"matchedFile":string|null}`.

use std::cell::RefCell;
use std::sync::OnceLock;

use tgg_hsd::DatFile;
use tgg_hsd::safety::{FingerprintBundle, SafetyVerdict, canonical_stem};
use wasm_bindgen::prelude::*;

static MELEE_FINGERPRINTS_BYTES: &[u8] = include_bytes!("../melee-ntsc-102.mep1");
static MELEE_BUNDLE: OnceLock<FingerprintBundle> = OnceLock::new();

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static TARGET_NAME: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static MESSAGE: RefCell<String> = const { RefCell::new(String::new()) };
}

fn bundle() -> &'static FingerprintBundle {
    MELEE_BUNDLE.get_or_init(|| {
        FingerprintBundle::from_bytes(MELEE_FINGERPRINTS_BYTES)
            .expect("bundled melee-ntsc-102.mep1 must be valid")
    })
}

fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        MESSAGE.with_borrow_mut(|message| *message = format!("panic: {info}"));
    }));
}

/// Reserve `len` bytes for the DAT and return where to write them.
#[wasm_bindgen]
pub fn input_buffer(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|input| {
        *input = vec![0; len];
        input.as_mut_ptr()
    })
}

/// Reserve `len` bytes for an optional UTF-8 expected disc filename (e.g.
/// `"PlFxNr.dat"` or `"GrNBa.dat"`). Pass `0` to clear it and rely on root
/// symbol auto-matching.
#[wasm_bindgen]
pub fn target_name_buffer(len: usize) -> *mut u8 {
    TARGET_NAME.with_borrow_mut(|name| {
        *name = vec![0; len];
        name.as_mut_ptr()
    })
}

/// Parse the input buffer. On `false`, the parse error is stored in the message.
#[wasm_bindgen]
pub fn validate_input() -> bool {
    install_panic_hook();
    let result = INPUT.with_borrow(|input| DatFile::parse(input).map(|_| ()));
    MESSAGE.with_borrow_mut(|message| {
        *message = result
            .as_ref()
            .err()
            .map(ToString::to_string)
            .unwrap_or_default();
    });
    result.is_ok()
}

/// Parse and MEP-1 classify the input buffer against the bundled NTSC 1.02
/// clean-room fingerprint table.
///
/// Returns `false` if the file is not a valid HSD DAT archive (the parse error
/// is stored in the message). Returns `true` if the DAT parsed cleanly; the
/// message then contains a JSON classification payload.
#[wasm_bindgen]
pub fn classify_input() -> bool {
    install_panic_hook();
    INPUT.with_borrow(|input| {
        if let Err(error) = DatFile::parse(input) {
            MESSAGE.with_borrow_mut(|message| *message = error.to_string());
            return false;
        }

        let target_name = TARGET_NAME.with_borrow(|raw| {
            std::str::from_utf8(raw)
                .ok()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned)
        });

        let (matched_file, verdict) = classify_bytes(input, target_name.as_deref());
        let json = format_classification_json(matched_file.as_deref(), &verdict);
        MESSAGE.with_borrow_mut(|message| *message = json);
        true
    })
}

fn classify_bytes(input: &[u8], target_name: Option<&str>) -> (Option<String>, SafetyVerdict) {
    let b = bundle();
    if let Some(name) = target_name {
        let verdict = b.verify_file(name, input);
        if verdict != SafetyVerdict::NotApplicable {
            return (Some(canonical_stem(name)), verdict);
        }
    }
    if let Some((stem, verdict)) = b.verify_by_roots(input) {
        return (Some(stem), verdict);
    }
    (None, SafetyVerdict::NotApplicable)
}

fn format_classification_json(matched_file: Option<&str>, verdict: &SafetyVerdict) -> String {
    let (status, reason, path) = match verdict {
        SafetyVerdict::Cosmetic => ("cosmetic", None, None),
        SafetyVerdict::Gameplay { reason, path } => {
            ("gameplay", Some(reason.as_str()), path.as_deref())
        }
        SafetyVerdict::NotApplicable => ("unclassified", None, None),
    };
    format!(
        r#"{{"status":{},"reason":{},"path":{},"matchedFile":{}}}"#,
        json_str(Some(status)),
        json_str(reason),
        json_str(path),
        json_str(matched_file),
    )
}

fn json_str(value: Option<&str>) -> String {
    let Some(s) = value else {
        return "null".into();
    };
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                use std::fmt::Write as _;
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// Where the message's UTF-8 bytes start.
#[wasm_bindgen]
pub fn message_ptr() -> *const u8 {
    MESSAGE.with_borrow(|message| message.as_ptr())
}

/// How many bytes the message has.
#[wasm_bindgen]
pub fn message_len() -> usize {
    MESSAGE.with_borrow(String::len)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_melee_fingerprints_decode_cleanly() {
        let b = bundle();
        assert!(b.entries.len() > 600);
        assert!(b.get("PlFxNr.dat").is_some());
        assert!(b.get("GrNBa.dat").is_some());
        assert!(b.get("IfAll.usd").is_some());
    }

    #[test]
    fn json_formatting_escapes_special_characters() {
        let verdict = SafetyVerdict::Gameplay {
            reason: "joint \"flags\"".into(),
            path: Some("root\\joint 0".into()),
        };
        assert_eq!(
            format_classification_json(Some("plfxnr"), &verdict),
            r#"{"status":"gameplay","reason":"joint \"flags\"","path":"root\\joint 0","matchedFile":"plfxnr"}"#
        );
    }
}
