/**
 * Shared editor construction for the example app's pages (the single-item page
 * in `main.ts` and the infinite-canvas page in `canvas/`): state, view, history,
 * keymaps, menu bar, gap/drop cursors, and the attributes-panel wiring.
 */

import { EditorState, NodeSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap, toggleMark, chainCommands } from 'prosemirror-commands';
import { history, undo, redo } from 'prosemirror-history';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import {
  menuBar,
  MenuItem,
  Dropdown,
  liftItem,
  selectParentNodeItem,
  undoItem,
  redoItem,
  icons,
  type IconSpec,
  type MenuElement
} from 'prosemirror-menu';
import {
  splitListItem,
  liftListItem,
  sinkListItem,
  wrapInList
} from 'prosemirror-schema-list';
import {
  tableEditing,
  columnResizing,
  goToNextCell,
  addRowAfter,
  addColumnAfter,
  deleteRow,
  deleteColumn,
  deleteTable
} from 'prosemirror-tables';
import { blockSelectPlugin, nodeAttrsSyncPlugin } from '@citolab/prose-extensions/prosemirror';
// The action pill's host-facing contract, shared by every interaction decorator.
import { QTI_OPEN_NODE_SETTINGS_EVENT } from '@citolab/prose-qti/components/shared';

import { attributesPanelPlugin, attributesPanelScopeKey } from './components/attributes-panel-plugin.js';
import { descriptors, editableAttrs, qtiPlugins } from './prosemirror-qti.js';
import { appSchema as schema } from './schema.js';
// Example app-level widget: edit a selected text-entry interaction's correct
// response with a plain <textarea> (the package ships only the data model).
import { textEntryWidgetPlugin } from './components/text-entry-widget.js';

import 'prosemirror-view/style/prosemirror.css';
import 'prosemirror-gapcursor/style/gapcursor.css';
import 'prosemirror-menu/style/menu.css';
import 'prosemirror-tables/style/tables.css';

import type { MarkType, Node as ProseMirrorNode } from 'prosemirror-model';
import type { QtiOpenNodeSettingsDetail } from '@citolab/prose-qti/components/shared';
import type { Command } from 'prosemirror-state';
import type { Plugin } from 'prosemirror-state';

/**
 * Standard ProseMirror list & table editing plugins (not QTI-specific): Enter
 * splits a list item, Tab/Shift-Tab indent list items or move between table
 * cells, plus column resizing and table cell selection/editing. These sit after
 * `qtiPlugins` and before `keymap(baseKeymap)` so unhandled keys fall through.
 */
const tableListPlugins: Plugin[] = [
  keymap({
    Enter: splitListItem(schema.nodes.list_item),
    Tab: chainCommands(sinkListItem(schema.nodes.list_item), goToNextCell(1)),
    'Shift-Tab': chainCommands(liftListItem(schema.nodes.list_item), goToNextCell(-1)),
    'Mod-[': liftListItem(schema.nodes.list_item),
    'Mod-]': sinkListItem(schema.nodes.list_item)
  }),
  columnResizing(),
  tableEditing()
];

/** A mark-toggle menu item that lights up when the mark is active. */
function markItem(markType: MarkType, label: string, title: string): MenuItem {
  return new MenuItem({
    run: toggleMark(markType),
    enable: state => !state.selection.empty,
    active: state => {
      const { from, $from, to, empty } = state.selection;
      return empty
        ? !!markType.isInSet(state.storedMarks ?? $from.marks())
        : state.doc.rangeHasMark(from, to, markType);
    },
    label,
    title
  });
}

/** A command-backed menu item (icon-only) that disables itself when the command can't run. */
function cmdItem(command: Command, icon: IconSpec, title: string): MenuItem {
  return new MenuItem({ run: command, enable: state => command(state), icon, title });
}

/** Dropdown of every registered interaction (descriptors that have an insert command). */
const insertInteractionDropdown = new Dropdown(
  descriptors.map(descriptor => {
    const command = descriptor.insertCommand!;
    return new MenuItem({
      run: command,
      enable: state => command(state),
      label: descriptor.tagName,
      title: `Insert ${descriptor.tagName} interaction`
    });
  }),
  { label: 'Insert' }
);

/** Insert a 3×3 table (first row as header cells) at the selection. */
const insertTable: Command = (state, dispatch) => {
  const { table, table_row, table_cell, table_header } = schema.nodes;
  const cells = (cell: typeof table_cell) => Array.from({ length: 3 }, () => cell.createAndFill()!);
  const rows = [
    table_row.create(null, cells(table_header)),
    table_row.create(null, cells(table_cell)),
    table_row.create(null, cells(table_cell))
  ];
  if (dispatch) dispatch(state.tr.replaceSelectionWith(table.create(null, rows)).scrollIntoView());
  return true;
};

/** A tiny menu bar: insert dropdown, marks, undo/redo, structural helpers, lists, and tables. */
const menuContent: MenuElement[][] = [
  [insertInteractionDropdown],
  [markItem(schema.marks.strong, 'B', 'Toggle bold'), markItem(schema.marks.em, 'i', 'Toggle italic')],
  [undoItem, redoItem],
  [
    cmdItem(wrapInList(schema.nodes.bullet_list), icons.bulletList, 'Wrap in bullet list'),
    cmdItem(wrapInList(schema.nodes.ordered_list), icons.orderedList, 'Wrap in ordered list')
  ],
  [
    cmdItem(insertTable, { text: '\u25A6' }, 'Insert table'),
    cmdItem(addRowAfter, { text: '\u2261' }, 'Add row after'),
    cmdItem(addColumnAfter, { text: '\u2980' }, 'Add column after'),
    cmdItem(deleteRow, { text: '\u2796\u2261' }, 'Delete row'),
    cmdItem(deleteColumn, { text: '\u2796\u2980' }, 'Delete column'),
    cmdItem(deleteTable, { text: '\u2715' }, 'Delete table')
  ],
  [liftItem, selectParentNodeItem]
];

/**
 * The plugin stack shared by every editor instance. `qtiPlugins` (the choice
 * Enter keymap + interaction plugins) and `tableListPlugins` (list-split + table
 * editing) are placed before `keymap(baseKeymap)` so their overrides win and
 * unhandled keys fall through; the attributes panel plugin is added per-editor in
 * `mountEditor` since it needs the panel host element.
 */
const editorPlugins: Plugin[] = [
  history(),
  keymap({ 'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo }),
  ...qtiPlugins,
  // Example: textarea widget for a selected text-entry interaction's correct response.
  textEntryWidgetPlugin(),
  ...tableListPlugins,
  keymap(baseKeymap),
  dropCursor(),
  gapCursor(),
  menuBar({ content: menuContent }),
  blockSelectPlugin,
  // Applies inline interaction attr edits (e.g. hottext radio clicks) that are
  // dispatched as `qti-prosemirror-node-attrs-change` events to the document.
  nodeAttrsSyncPlugin
];

/** Mount an editor for `doc` into `container`, wiring the attributes panel into `panelEl`. */
export function mountEditor(container: HTMLElement, doc: ProseMirrorNode, panelEl: HTMLElement): EditorView {
  const view = new EditorView(container, {
    state: EditorState.create({
      doc,
      plugins: [...editorPlugins, attributesPanelPlugin(panelEl, { editableAttrs })]
    }),
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
    }
  });

  /*
   * The decorations' settings action only dispatches an event — it deliberately does not know
   * what a host's properties UI is. This app has one, so the pill scopes it: the panel drops to the
   * interaction and whatever is selected inside it, instead of listing the chain from the document
   * down.
   *
   * That is the difference between the pill and simply clicking into the interaction, which already
   * showed the interaction as one section among five. A control labelled "settings" is promising
   * that interaction's settings; scoping is what makes the label true.
   *
   * Selecting the node as well is what keeps it visibly active — the decorator emits the pill only
   * while the selection is inside the interaction, and the ring follows the pill. It also gives the
   * scope its exit: the panel's plugin state drops the scope as soon as the selection leaves, so
   * clicking anywhere else restores the full chain with nothing to wire.
   *
   * Listened for on the container rather than `view.dom` because the pill is a widget decoration
   * that can sit outside the editable root's subtree; the event bubbles and is `composed`, so the
   * container catches it either way.
   */
  container.addEventListener(QTI_OPEN_NODE_SETTINGS_EVENT, event => {
    const { pos } = (event as CustomEvent<QtiOpenNodeSettingsDetail>).detail;
    if (!view.state.doc.nodeAt(pos)) return;

    view.dispatch(
      view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)).setMeta(attributesPanelScopeKey, pos)
    );
    view.focus();
  });

  return view;
}
