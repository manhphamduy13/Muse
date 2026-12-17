export interface IconCategory {
  id: string;
  label: string;
  keywords: string;
  icons: string[];
}

// A shared, offline icon library for every editable icon surface in Muse.
export const ICON_CATEGORIES: IconCategory[] = [
  { id: 'popular', label: 'Popular', keywords: 'popular common favorite basic', icons: ['📝', '📄', '📚', '💡', '⭐', '🌟', '🔥', '✅', '📌', '🎯', '🚀', '⚡', '🔔', '❤️', '🏠', '🏢'] },
  { id: 'finance', label: 'Finance', keywords: 'finance money banking investment crypto stock budget accounting', icons: ['💰', '💵', '💴', '💶', '💷', '🪙', '💳', '🏦', '📈', '📉', '📊', '🧾', '💹', '🤑', '₿', '💸'] },
  { id: 'business', label: 'Business', keywords: 'business work office company sales strategy startup', icons: ['💼', '🏢', '🤝', '📣', '📇', '🗂️', '📋', '🖇️', '🗃️', '🏷️', '📦', '🛒', '🏪', '🏭', '👔', '📅'] },
  { id: 'technology', label: 'Technology', keywords: 'technology software code computer ai cloud data engineering', icons: ['💻', '🖥️', '⌨️', '🖱️', '📱', '🤖', '🧠', '⚙️', '🛠️', '🔧', '☁️', '🗄️', '🔌', '📡', '🧑‍💻', '🧪'] },
  { id: 'science', label: 'Science', keywords: 'science research laboratory physics chemistry space', icons: ['🔬', '🔭', '🧬', '🧫', '⚗️', '🧪', '🧲', '⚛️', '🌡️', '🩻', '🛰️', '🌌', '🌍', '📐', '📏', '🔢'] },
  { id: 'education', label: 'Education', keywords: 'education school learning book university study', icons: ['🎓', '🏫', '📚', '📖', '✏️', '🖊️', '📝', '🧮', '🗺️', '🌐', '👩‍🏫', '🧑‍🎓', '📕', '📗', '📘', '📙'] },
  { id: 'health', label: 'Health', keywords: 'health medicine hospital fitness wellness medical', icons: ['❤️‍🩹', '🏥', '⚕️', '🩺', '💊', '💉', '🧘', '🏃', '🏋️', '🥗', '🫀', '🧠', '🦷', '👁️', '🩹', '🚑'] },
  { id: 'creative', label: 'Creative', keywords: 'creative design art music photo video writing', icons: ['🎨', '🖌️', '✍️', '🎭', '🎬', '📷', '🎥', '🎵', '🎧', '🎸', '🎹', '🧵', '🪄', '💎', '🌈', '✨'] },
  { id: 'marketing', label: 'Marketing', keywords: 'marketing communication social brand campaign content', icons: ['📣', '📢', '🎙️', '💬', '🗨️', '📨', '📩', '📧', '🌐', '📱', '👥', '🎯', '🏷️', '📰', '🪧', '📸'] },
  { id: 'legal', label: 'Legal', keywords: 'legal law government security policy compliance', icons: ['⚖️', '🏛️', '📜', '🛡️', '🔐', '🔏', '🕵️', '👮', '🗳️', '✍️', '📑', '✅', '🚨', '🔒', '🔑', '🏅'] },
  { id: 'project', label: 'Projects', keywords: 'project task planning agile roadmap productivity', icons: ['🎯', '✅', '☑️', '📌', '📍', '🚩', '🗓️', '⏱️', '⏳', '🔄', '🚀', '🧩', '🪜', '🏁', '📋', '🗒️'] },
  { id: 'people', label: 'People', keywords: 'people team community family user customer', icons: ['👤', '👥', '🫂', '🤝', '🙋', '🧑‍🤝‍🧑', '👨‍👩‍👧‍👦', '🧑‍💼', '🧑‍🔬', '🧑‍🎨', '🧑‍🚀', '🦸', '🗣️', '💬', '❤️', '🌍'] },
  { id: 'travel', label: 'Travel', keywords: 'travel transport place hotel vacation logistics', icons: ['✈️', '🚗', '🚆', '🚢', '🗺️', '🧭', '🏨', '🏖️', '🏕️', '🏔️', '🗼', '🌆', '🎒', '🧳', '📍', '🌏'] },
  { id: 'food', label: 'Food', keywords: 'food restaurant cooking drink cafe agriculture', icons: ['🍽️', '🍳', '🥘', '🍜', '🍕', '🥗', '🍎', '☕', '🍵', '🍷', '🍰', '🧑‍🍳', '🌾', '🚜', '🏪', '🥕'] },
  { id: 'nature', label: 'Nature', keywords: 'nature environment weather animal plant sustainability', icons: ['🌱', '🌿', '🌳', '🌲', '🌻', '🌊', '☀️', '🌙', '⛅', '❄️', '🔥', '♻️', '🐾', '🦋', '🐝', '🌍'] },
  { id: 'sports', label: 'Sports', keywords: 'sport game competition fitness esports', icons: ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏓', '🏸', '🏊', '🚴', '🏃', '🏆', '🥇', '🎮', '♟️', '🎲'] },
  { id: 'status', label: 'Status', keywords: 'status priority warning info progress', icons: ['✅', '❌', '⚠️', 'ℹ️', '❓', '❗', '🟢', '🟡', '🔴', '🔵', '⚪', '⚫', '🔄', '⏸️', '▶️', '🆕'] },
  { id: 'objects', label: 'Objects', keywords: 'object tool home device office', icons: ['🔑', '🔒', '💡', '🔦', '📎', '✂️', '📏', '🧰', '🔨', '🪛', '🧲', '🗑️', '🎁', '🪴', '🕯️', '🚪'] },
];

export const ALL_ICONS = [...new Set(ICON_CATEGORIES.flatMap((category) => category.icons))];
