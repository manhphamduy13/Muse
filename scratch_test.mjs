import { JSDOM } from 'jsdom';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { IndependentLine } from './src/lib/independentLineExtension.ts';
import { StructuredBlockIdentity } from './src/lib/structuredBlockExtension.ts';
import fs from 'fs';

// Setup DOM environment
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="editor"></div></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.Node = dom.window.Node;
global.HTMLElement = dom.window.HTMLElement;
global.HTMLParagraphElement = dom.window.HTMLParagraphElement;
global.NodeFilter = dom.window.NodeFilter;

const html = fs.readFileSync('C:\\Users\\DELL\\.gemini\\antigravity-ide\\brain\\24c60fd9-ea5b-44da-b97a-b00f9d0ae12f\\scratch\\os_page_content.html', 'utf-8');

console.log("Creating editor with OS page content...");
const editor = new Editor({
  element: document.getElementById('editor'),
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      bulletList: false,
      orderedList: false,
      listItem: false,
    }),
    IndependentLine,
    StructuredBlockIdentity,
  ],
  content: html,
});

console.log("Editor created. Doc child count:", editor.state.doc.childCount);

// Find the block "Có 3 cách nhìn nhận"
let targetNode = null;
let targetPos = null;
editor.state.doc.descendants((node, pos) => {
  if (node.type.name === 'paragraph' && node.textContent.includes('Có 3 cách nhìn nhận')) {
    targetNode = node;
    targetPos = pos;
  }
});

console.log("Target block found:", targetPos, targetNode?.attrs);
