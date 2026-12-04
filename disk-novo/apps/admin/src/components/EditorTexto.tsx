import { useEffect, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

/**
 * Editor visual (negrito, títulos, listas, links) no lugar do HTML cru do Sige.
 * Gera HTML simples; a API higieniza antes de gravar.
 */
export function EditorTexto({
  valor,
  aoMudar,
  desabilitado = false,
}: {
  valor: string;
  aoMudar: (html: string) => void;
  desabilitado?: boolean;
}) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } })],
    content: valor,
    editable: !desabilitado,
    onUpdate: ({ editor: e }) => aoMudar(e.isEmpty ? '' : e.getHTML()),
    editorProps: { attributes: { class: 'texto-rico min-h-48 px-3 py-2 focus:outline-none' } },
  });

  // Valor trocado de fora (ex.: recarregou o evento) sem ser digitação.
  useEffect(() => {
    if (editor && !editor.isFocused && valor !== editor.getHTML() && !(valor === '' && editor.isEmpty)) {
      editor.commands.setContent(valor, { emitUpdate: false });
    }
  }, [editor, valor]);

  const estado = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      negrito: e?.isActive('bold'),
      italico: e?.isActive('italic'),
      sublinhado: e?.isActive('underline'),
      h2: e?.isActive('heading', { level: 2 }),
      h3: e?.isActive('heading', { level: 3 }),
      lista: e?.isActive('bulletList'),
      numerada: e?.isActive('orderedList'),
      link: e?.isActive('link'),
    }),
  });

  if (!editor) return null;
  const c = () => editor.chain().focus();
  const link = () => {
    const atual = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Endereço do link (vazio remove):', atual ?? 'https://');
    if (url === null) return;
    if (!url.trim()) c().unsetLink().run();
    else c().extendMarkRange('link').setLink({ href: url.trim() }).run();
  };

  return (
    <div className="rounded border bg-superficie">
      {!desabilitado && (
        <div className="flex flex-wrap gap-0.5 border-b bg-realce p-1">
          <BotaoEditor ativo={estado?.negrito} titulo="Negrito" onClick={() => c().toggleBold().run()}><b>N</b></BotaoEditor>
          <BotaoEditor ativo={estado?.italico} titulo="Itálico" onClick={() => c().toggleItalic().run()}><i>I</i></BotaoEditor>
          <BotaoEditor ativo={estado?.sublinhado} titulo="Sublinhado" onClick={() => c().toggleUnderline().run()}><u>S</u></BotaoEditor>
          <Separador />
          <BotaoEditor ativo={estado?.h2} titulo="Título" onClick={() => c().toggleHeading({ level: 2 }).run()}>Título</BotaoEditor>
          <BotaoEditor ativo={estado?.h3} titulo="Subtítulo" onClick={() => c().toggleHeading({ level: 3 }).run()}>Subtítulo</BotaoEditor>
          <Separador />
          <BotaoEditor ativo={estado?.lista} titulo="Lista" onClick={() => c().toggleBulletList().run()}>• Lista</BotaoEditor>
          <BotaoEditor ativo={estado?.numerada} titulo="Lista numerada" onClick={() => c().toggleOrderedList().run()}>1. Lista</BotaoEditor>
          <BotaoEditor ativo={estado?.link} titulo="Link" onClick={link}>Link</BotaoEditor>
          <Separador />
          <BotaoEditor titulo="Limpar formatação" onClick={() => c().unsetAllMarks().clearNodes().run()}>Limpar</BotaoEditor>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

function BotaoEditor({ ativo, titulo, onClick, children }: { ativo?: boolean; titulo: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={titulo}
      onClick={onClick}
      className={`rounded px-2 py-1 text-xs ${ativo ? 'bg-superficie font-medium shadow-sm' : 'text-suave hover:bg-superficie hover:text-texto'}`}
    >
      {children}
    </button>
  );
}

const Separador = () => <span className="mx-1 w-px self-stretch bg-borda" />;
