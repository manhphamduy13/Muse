import React from 'react';
import { LayoutTemplate, X } from 'lucide-react';
import { MUSE_TEMPLATES, MuseTemplate } from '../lib/templates';

export const TemplateGallery: React.FC<{ isOpen: boolean; onSelect: (template: MuseTemplate) => void; onClose: () => void }> = ({ isOpen, onSelect, onClose }) => {
  if (!isOpen) return null;
  return <div className="modal-backdrop template-backdrop" onMouseDown={onClose}>
    <section className="template-gallery glass-panel" onMouseDown={event => event.stopPropagation()}>
      <header><div><span className="preferences-icon"><LayoutTemplate size={18} /></span><div><h2>Start with a template</h2><p>Choose a structure and make it yours.</p></div></div><button className="icon-button" onClick={onClose}><X size={17} /></button></header>
      <div className="template-grid">{MUSE_TEMPLATES.map(template => <button key={template.id} className="template-card" onClick={() => onSelect(template)}>
        <div className="template-cover" style={{ backgroundImage: `url(${template.coverImage})` }}><span>{template.icon}</span></div>
        <div><strong>{template.name}</strong><p>{template.description}</p></div>
      </button>)}</div>
    </section>
  </div>;
};
