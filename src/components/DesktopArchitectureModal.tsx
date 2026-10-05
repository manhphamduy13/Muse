import React from 'react';
import { Code2, Database, Github, Layers, ShieldCheck, Sparkles, X } from 'lucide-react';

export const DesktopArchitectureModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  const features = [
    [Layers, 'React + Tiptap', 'A modular block editor with templates, nested pages, search, and keyboard-first workflows.'],
    [Code2, 'Electron bridge', 'A context-isolated preload exposes only the desktop capabilities Muse needs.'],
    [Database, 'Local-first workspace', 'Pages save instantly in the local application profile before optional synchronization.'],
    [Github, 'Portable GitHub database', 'Push or pull the muse.workspace.v1 JSON structure through the GitHub Contents API.'],
    [Sparkles, 'Bring-your-own AI key', 'Gemini requests stream through the local Electron server; Muse does not operate a key relay.'],
    [ShieldCheck, 'User-controlled connections', 'OAuth credentials, encrypted tokens, update source, and repository settings remain under your control.'],
  ] as const;
  return <div className="architecture-backdrop" onMouseDown={onClose}><section className="architecture-panel glass-panel muse-architecture" onMouseDown={event => event.stopPropagation()}>
    <header><div><span className="preferences-icon"><Code2 size={18}/></span><div><h2>Muse architecture</h2><p>Open-source, local-first, and designed to be forked.</p></div></div><button className="icon-button" onClick={onClose}><X size={17}/></button></header>
    <div className="architecture-grid">{features.map(([Icon, title, text]) => <article key={title}><Icon size={19}/><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
    <div className="architecture-code"><strong>Build Muse locally</strong><code>npm install{`\n`}npm run electron:dev{`\n`}npm run electron:build</code></div>
  </section></div>;
};
