mod native_pgo;

fn main() {
    let src_dir = std::path::Path::new("src");

    let mut c_config = cc::Build::new();
    c_config.std("c11").include(src_dir);

    #[cfg(target_env = "msvc")]
    c_config.flag("-utf-8");

    if std::env::var("TARGET").unwrap() == "wasm32-unknown-unknown" {
        let Ok(wasm_headers) = std::env::var("DEP_TREE_SITTER_LANGUAGE_WASM_HEADERS") else {
            panic!(
                "Environment variable DEP_TREE_SITTER_LANGUAGE_WASM_HEADERS must be set by the language crate"
            );
        };

        c_config.include(&wasm_headers);
    }

    let parser_path = src_dir.join("parser.c");
    c_config.file(&parser_path);
    println!("cargo:rerun-if-changed={}", parser_path.to_str().unwrap());

    let scanner_path = src_dir.join("scanner.c");
    if scanner_path.exists() {
        c_config.file(&scanner_path);
        println!("cargo:rerun-if-changed={}", scanner_path.to_str().unwrap());
    }

    let script_dir = std::path::Path::new("grammars/script/src");
    let script_sources = [script_dir.join("parser.c"), script_dir.join("scanner.c")];
    for path in &script_sources {
        println!("cargo:rerun-if-changed={}", path.display());
    }
    let profile = std::path::Path::new("bindings/rust/native-pgo-javascript_script.proftext");
    if !native_pgo::add_objects(&mut c_config, &script_sources, "z", profile) {
        c_config.files(&script_sources);
    }

    println!("cargo:rerun-if-changed=src/function_context.h");
    println!("cargo:rerun-if-changed=src/literal.h");
    c_config.compile("tree-sitter-javascript");
}
