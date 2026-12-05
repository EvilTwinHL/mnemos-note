// Значки застосунку: один професійний набір Lucide (лінія 1,75 px на сітці 24 × 24).
// Ключі — внутрішні назви застосунку, щоб решта коду не залежала від назв набору.
import {
  AppWindow, Archive, ArrowRightToLine, ArrowUpDown, Bell, Bold, BookOpen, Calendar, Check, ChevronDown, ChevronLeft,
  ChevronRight, ChevronUp, ClipboardPaste, Code, Copy, Download, Ellipsis, Eraser, Eye, FilePlus, FileSymlink,
  FileText, Folder, Globe, Hash, Image, Inbox, Info, Italic, Languages, LayoutGrid, Link, List, ListChecks,
  ListOrdered, ListTree, Lock, Mail, Maximize, Menu, Mic, PanelLeft, PanelRight, Paperclip, Pencil, Pin, Plus, Quote,
  RotateCcw, ScanText, Scissors, Search, Send, Settings, SlidersHorizontal, Smile, Sparkles, SquareKanban, Star,
  Strikethrough, Sun, Table, Tag, Trash2, TriangleAlert, Undo2, Redo2, Users, Waypoints, X,
  type IconNode,
} from 'lucide'

const svg = (node: IconNode): string =>
  node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')

const SET: Record<string, IconNode> = {
  note: FileText, folder: Folder, inbox: Inbox, module: LayoutGrid, search: Search, plus: Plus, users: Users, close: X,
  table: Table, 'chev-u': ChevronUp, focus: Maximize, outline: ListTree, scan: ScanText, mic: Mic, image: Image,
  bell: Bell, noteplus: FilePlus, gear: Settings, book: BookOpen, tagicon: Tag, linknote: FileSymlink,
  listpane: PanelLeft, sun: Sun, calendar: Calendar, graph: Waypoints, board: SquareKanban, lock: Lock,
  'chev-r': ChevronRight, 'chev-l': ChevronLeft, 'chev-d': ChevronDown, undo: Undo2, redo: Redo2, cut: Scissors,
  copy: Copy, paste: ClipboardPaste, save: Download, bold: Bold, italic: Italic, strike: Strikethrough, code: Code,
  list: List, ol: ListOrdered, quote: Quote, check: ListChecks, tick: Check, link: Link, smile: Smile, more: Ellipsis,
  eraser: Eraser, count: Hash, eye: Eye, panel: PanelRight, star: Star, pin: Pin, archive: Archive, trash: Trash2,
  restore: RotateCcw, globe: Globe, info: Info, menu: Menu, sliders: SlidersHorizontal, tag: Tag, sort: ArrowUpDown,
  clip: Paperclip, send: Send, mail: Mail, web: AppWindow, warn: TriangleAlert, sparkle: Sparkles,
  translate: Languages, pencil: Pencil, move: ArrowRightToLine, copy2: Copy,
}

export const ICONS: Record<string, string> = Object.fromEntries(Object.entries(SET).map(([name, node]) => [name, svg(node)]))
