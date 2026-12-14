import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView } from "@codemirror/view";
import type { SupportedLanguage } from "../../types/analysis";

interface CodeInputEditorProps {
  value: string;
  onChange: (val: string) => void;
  language: SupportedLanguage;
  theme: "light" | "dark";
  fontSize: number;
  tabSize: number;
}

export function CodeInputEditor({
  value,
  onChange,
  language,
  theme,
  fontSize,
  tabSize,
}: CodeInputEditorProps) {
  const extensions = useMemo(() => {
    const langExt =
      language === "python"
        ? python()
        : language === "javascript"
        ? javascript({ jsx: true })
        : language === "typescript"
        ? javascript({ jsx: true, typescript: true })
        : language === "java"
        ? java()
        : cpp();

    const fontTheme = EditorView.theme({
      "&": { fontSize: `${fontSize}px` },
      ".cm-content": { fontFamily: '"JetBrains Mono", ui-monospace, monospace' },
      ".cm-gutters": { fontFamily: '"JetBrains Mono", ui-monospace, monospace' },
    });

    return [langExt, fontTheme];
  }, [language, fontSize]);

  return (
    <div className="rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#282c34]">
      <CodeMirror
        value={value}
        height="420px"
        theme={theme === "dark" ? oneDark : "light"}
        extensions={extensions}
        onChange={onChange}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          highlightActiveLine: true,
          foldGutter: true,
          indentOnInput: true,
          bracketMatching: true,
          tabSize,
        }}
      />
    </div>
  );
}
