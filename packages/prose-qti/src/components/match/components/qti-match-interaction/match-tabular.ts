import { css, html, type LitElement, type ReactiveController } from 'lit';

import {
  getChoices,
  getMatchSets,
  parseCorrectResponseAsPairs,
  serializePairs,
  type TabularMatchAssociation,
  type TabularMatchAssociationChangeDetail,
} from './match-shared.js';

export interface TabularHost extends LitElement {
  correctResponse: string | string[] | null;
  dataFirstColumnHeader: string | null;
  /** Single entry point on the host so controllers don't litter dispatchEvent calls. */
  emitNodeAttrsChange(detail: {
    nodeType: string;
    tagName: string;
    attrs: Record<string, unknown>;
  }): void;
  emitTabularAssociationChange(detail: TabularMatchAssociationChangeDetail): void;
  /** Hands the links to the host, which owns the correction provider and decides the roles. */
  publishCorrection(links: readonly { drag: string; drop: string }[], pending: string | null): void;
}

/**
 * Tabular shadow CSS — kept inline (NOT a separate styles module). Cross-module
 * `css` template literals are unreliable in this monorepo: the CSSResult
 * constructor identity check in LitElement.elementStyles can fail and the
 * styles silently don't adopt. Keep this `css` adjacent to the consumer.
 *
 * Visual styling (borders, colors, header background, indicator look, hover)
 * comes from the shared lightdom theme via `::part(…)` selectors — see
 * @qti-components/theme/.../qti-match-interaction-tabular.css. This shadow
 * sheet only handles the subgrid layout primitives that ::part() can't reach.
 */
export const tabularStyles = css`
  :host(.qti-match-tabular) {
    display: block;
    margin: 0.5rem 0;
    white-space: normal;
  }
  :host(.qti-match-tabular) slot:not([hidden]) {
    display: contents;
  }
  :host(.qti-match-tabular) [part='grid'] {
    display: grid;
    width: fit-content;
    max-width: 100%;
    grid-template-columns: minmax(min-content, max-content) repeat(var(--qti-match-cols, 1), auto);
    grid-template-rows: auto repeat(var(--qti-match-rows, 1), auto);
  }
  :host(.qti-match-tabular) [part~='columns'] {
    grid-column: 2 / -1;
    grid-row: 1;
    display: grid;
    grid-template-columns: subgrid;
  }
  :host(.qti-match-tabular) [part~='rows'] {
    grid-column: 1;
    grid-row: 2 / -1;
    display: grid;
    grid-template-rows: subgrid;
  }
  :host(.qti-match-tabular) [part~='cells'] {
    grid-column: 2 / -1;
    grid-row: 2 / -1;
    display: grid;
    grid-template-columns: subgrid;
    grid-template-rows: subgrid;
  }
  :host(.qti-match-tabular) ::slotted(qti-simple-match-set) {
    display: contents;
  }

  /*
   * The radio/checkbox box centres its own mark. Mirrors
   * qti-match-interaction-tabular.styles.ts in @qti-components/match-interaction, which carries the
   * identical rule and explains why it belongs to the component rather than the theme: the cells are
   * plain spans in an interaction's own shadow root, and a document-level rule reaching them through
   * ::part() would also override qti-simple-choice's flex centring in non-tabular mode.
   *
   * This is what was missing: the theme sizes and paints the mark (8px, white, round) but sizing
   * does nothing to a display:inline span, so the checked radios rendered as an empty purple ring.
   * Making the box a flex container blockifies the mark as a flex item, which is exactly how the
   * runtime gets display:block on it — no rule targets the mark directly in either repo.
   */
  :host(.qti-match-tabular) [part~='control'] {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
`;

/**
 * Tabular-mode controller. Owns:
 *  - structural observers (match-set add/remove via host childList; choice
 *    add/remove per match-set with childList only — NO subtree:true)
 *  - the reactive list of sourceChoices / targetChoices used by render()
 *  - the slot routing under manual slot assignment
 *  - the change event handler that flushes back into the PM doc
 */
export class TabularController implements ReactiveController {
  private host: TabularHost;
  private hostObserver: MutationObserver | null = null;
  private matchSetObservers = new Map<HTMLElement, MutationObserver>();

  sourceChoices: HTMLElement[] = [];
  targetChoices: HTMLElement[] = [];

  constructor(host: TabularHost) {
    this.host = host;
    host.addController(this);
  }

  hostConnected(): void {
    this.observeHost();
    this.recomputeChoices();
  }

  hostDisconnected(): void {
    this.hostObserver?.disconnect();
    this.hostObserver = null;
    for (const obs of this.matchSetObservers.values()) obs.disconnect();
    this.matchSetObservers.clear();
  }

  /** Called from the host's updated(). slot.assign() is idempotent. */
  routeSlots(
    promptSlot: HTMLSlotElement | null,
    rowsSlot: HTMLSlotElement | null,
    colsSlot: HTMLSlotElement | null,
  ): void {
    const prompts = Array.from(this.host.querySelectorAll(':scope > qti-prompt')) as HTMLElement[];
    const [sourceSet, targetSet] = getMatchSets(this.host);
    promptSlot?.assign(...prompts);
    rowsSlot?.assign(...(sourceSet ? [sourceSet] : []));
    colsSlot?.assign(...(targetSet ? [targetSet] : []));
  }

  /** External trigger (e.g. PM nodeView update()). */
  rerender(): void {
    this.recomputeChoices();
  }

  private observeHost(): void {
    if (this.hostObserver) return;
    this.hostObserver = new MutationObserver(() => this.recomputeChoices());
    this.hostObserver.observe(this.host, { childList: true });
  }

  private syncMatchSetObservers(sets: HTMLElement[]): void {
    for (const [set, obs] of this.matchSetObservers) {
      if (!sets.includes(set)) {
        obs.disconnect();
        this.matchSetObservers.delete(set);
      }
    }
    for (const set of sets) {
      if (this.matchSetObservers.has(set)) continue;
      const obs = new MutationObserver(() => this.recomputeChoices());
      obs.observe(set, { childList: true });
      this.matchSetObservers.set(set, obs);
    }
  }

  private recomputeChoices(): void {
    const [sourceSet, targetSet] = getMatchSets(this.host);
    this.syncMatchSetObservers(
      [sourceSet, targetSet].filter((s): s is HTMLElement => s != null),
    );
    this.sourceChoices = getChoices(sourceSet);
    this.targetChoices = getChoices(targetSet);
    this.publish();
    this.host.requestUpdate();
  }

  /**
   * Publish the same links the matrix is drawn from.
   *
   * Both modes hold the same answer key — this one parses it out of `correct-response` and writes it
   * back from the checked cells — so the correction state has to be published here too, or it would
   * describe the interaction only while it happened to be in drag-drop mode. Without this a choice
   * ProseMirror created after a switch to tabular would subscribe and be handed whatever the other
   * mode last said.
   *
   * `pending` is always null: tabular has no pick-up gesture, a cell is ticked or it is not.
   */
  private publish(links?: readonly string[]): void {
    const pairs = links ?? parseCorrectResponseAsPairs(this.host.correctResponse);
    this.host.publishCorrection(
      Array.from(pairs, pair => {
        const [drag, drop] = pair.split(' ');
        return { drag, drop };
      }),
      null,
    );
  }

  /** Returns the entire tabular shadow body for the host's render(). */
  render() {
    const cols = this.targetChoices.length;
    const rows = this.sourceChoices.length;
    const correctResponse = parseCorrectResponseAsPairs(this.host.correctResponse);
    const firstColumnHeader = this.host.dataFirstColumnHeader ?? '';

    return html`
      <slot name="prompt"></slot>
      <div
        part="grid"
        style="--qti-match-rows: ${rows}; --qti-match-cols: ${cols};"
        contenteditable="false"
        @change=${this.onCellChange}
        @click=${stopEvent}
        @mousedown=${stopEvent}
      >
        <div part="corner">${firstColumnHeader}</div>
        <div part="columns"><slot name="match-cols" part="column-header"></slot></div>
        <div part="rows"><slot name="match-rows" part="row-header"></slot></div>
        <div part="cells">
          ${rows === 0 || cols === 0
            ? html``
            : this.sourceChoices.flatMap((source, r) =>
                this.renderRowCells(source, r, correctResponse),
              )}
        </div>
      </div>
    `;
  }

  private renderRowCells(source: HTMLElement, r: number, correctResponse: Set<string>) {
    const sourceId = source.getAttribute('identifier') ?? '';
    const matchMaxAttr = source.getAttribute('match-max');
    const matchMax = matchMaxAttr == null ? 1 : Number(matchMaxAttr);
    const type: 'radio' | 'checkbox' = matchMax === 1 ? 'radio' : 'checkbox';

    return this.targetChoices.map((target, c) => {
      const targetId = target.getAttribute('identifier') ?? '';
      const pair = `${sourceId} ${targetId}`;
      const checked = correctResponse.has(pair);
      const checkedToken = checked ? 'checked' : '';
      const controlPart = `control ${type} ${checkedToken}`.trim();
      const controlMarkPart = `control-mark ${type} ${checkedToken}`.trim();
      return html`
        <label
          part="cell"
          style="grid-column: ${c + 1}; grid-row: ${r + 1}; display: flex; align-items: center; justify-content: center; cursor: pointer;"
        >
          <input
            type=${type}
            hidden
            name=${sourceId}
            .value=${pair}
            .checked=${checked}
            data-pair=${pair}
          />
          <span part=${controlPart}>
            <span part=${controlMarkPart}></span>
          </span>
        </label>
      `;
    });
  }

  private collectCheckedPairs(): string[] {
    const inputs = this.host.renderRoot.querySelectorAll<HTMLInputElement>(
      'input[data-pair]',
    );
    const pairs: string[] = [];
    for (const input of inputs) {
      if (input.checked) {
        const pair = input.getAttribute('data-pair');
        if (pair) pairs.push(pair);
      }
    }
    return pairs;
  }

  private onCellChange = (): void => {
    const pairs = this.collectCheckedPairs();
    const correctResponse = serializePairs(pairs);
    this.publish(pairs);

    this.host.emitNodeAttrsChange({
      nodeType: 'qtiMatchInteractionTabular',
      tagName: 'qti-match-interaction',
      attrs: { correctResponse },
    });

    this.host.emitTabularAssociationChange({
      associations: pairs.map(pair => pair.split(' ', 2) as TabularMatchAssociation),
    });
  };
}

function stopEvent(event: Event): void {
  event.stopPropagation();
}
