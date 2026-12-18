import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { VocabularyMixin } from '@qti-components/interactions-core';

import { Interaction } from '@citolab/prose-qti/components/shared/components/interaction.js';
import { QTI_CORRECT_RESPONSE_TOGGLE_EVENT } from '@citolab/prose-qti/components/shared';

import styles from './qti-choice-interaction.styles.js';


export type Orientation = 'horizontal' | 'vertical' | undefined;
const ChoiceInteractionBase = VocabularyMixin(Interaction, 'qti-simple-choice') as typeof Interaction;

/**
 * Editor component for qti-choice-interaction. Presents a list of `qti-simple-choice`
 * children; clicking a choice's control marks it as the correct response.
 *
 * @customElement qti-choice-interaction
 * @attr {string} response-identifier - Required. Identifier of the response variable this
 * interaction is bound to; the response variable has base-type `identifier`.
 * @attr {number} min-choices - Minimum number of choices the candidate must select before the
 * interaction counts as answered.
 * @attr {number} max-choices - Maximum number of choices the candidate may select. `1` is a
 * single-response item, `0` means unlimited — this attribute alone is what separates single
 * from multiple response.
 * @attr {'qti-orientation-vertical'|'qti-orientation-horizontal'} class - Shared interaction
 * vocabulary controlling choice layout. Preferred over the deprecated `orientation` attribute.
 * @attr {string} correct-response - Answer key held on the element while authoring. The
 * `identifier` of each correct `qti-simple-choice`, comma-separated (`choice1,choice3`); order
 * is not significant. Converted to and from `qti-correct-response` on import/export.
 */
export class QtiChoiceInteractionEdit extends ChoiceInteractionBase {
  static override styles = styles;

  @property({ type: Number, attribute: 'min-choices' })
  minChoices = 0;

  @property({ type: Number, attribute: 'max-choices' })
  maxChoices = 1;

  @property({ type: String, attribute: 'class' })
  classes: 'qti-orientation-vertical' | 'qti-orientation-horizontal' | undefined;

  protected _internals: ElementInternals;
  #mutationObserver: MutationObserver | null = null;

  constructor() {
    super();
    this._internals = this.attachInternals();
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.#updateChoices();
    this.addEventListener(QTI_CORRECT_RESPONSE_TOGGLE_EVENT, this.#handleCorrectResponseToggle);
    this.#mutationObserver = new MutationObserver(() => this.#updateChoices());
    this.#mutationObserver.observe(this, { childList: true, subtree: true });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(QTI_CORRECT_RESPONSE_TOGGLE_EVENT, this.#handleCorrectResponseToggle);
    this.#mutationObserver?.disconnect();
    this.#mutationObserver = null;
  }

  /**
   * A child choice toggled its selected state. Aggregate the selected
   * identifiers across all choices, derive `maxChoices` (single vs. multiple),
   * and ask the editor to persist `correctResponse`/`maxChoices` onto this
   * interaction node via the shared node-attrs-sync plugin.
   */
  #handleCorrectResponseToggle = () => {
    const selected: string[] = [];
    this.querySelectorAll<HTMLElement & { selected?: boolean; identifier?: string }>('qti-simple-choice').forEach(
      choice => {
        if (choice.selected) selected.push(choice.identifier ?? choice.getAttribute('identifier') ?? '');
      },
    );

    const correctResponse = selected.length > 0 ? selected.filter(Boolean).join(',') : null;
    const maxChoices = selected.length <= 1 ? 1 : 0;

    this.dispatchEvent(
      new CustomEvent('qti-prosemirror-node-attrs-change', {
        detail: {
          nodeType: 'qtiChoiceInteraction',
          tagName: 'qti-choice-interaction',
          attrs: { correctResponse, maxChoices },
        },
        bubbles: true,
        composed: true,
      }),
    );
  };

  override updated(changedProperties: Map<string, unknown>) {
    super.updated(changedProperties);
    if (changedProperties.has('maxChoices')) {
      this.#updateChoices();
    }
    if (changedProperties.has('correctResponse')) {
      this.#syncSelectedChoices();
    }
  }

  #syncSelectedChoices() {
    const identifiers = new Set(
      typeof this.correctResponse === 'string' && this.correctResponse
        ? this.correctResponse.split(',')
        : Array.isArray(this.correctResponse)
          ? this.correctResponse
          : [],
    );
    this.querySelectorAll<HTMLElement & { setSelected?: (v: boolean) => void; identifier?: string }>(
      'qti-simple-choice',
    ).forEach(choice => {
      choice.setSelected?.(identifiers.has(choice.identifier ?? ''));
    });
  }

  #updateChoices() {
    this._internals.role = this.maxChoices === 1 ? 'radiogroup' : null;
    const role = this.maxChoices === 1 ? 'radio' : 'checkbox';
    this.querySelectorAll('qti-simple-choice').forEach((choice: any) => {
      choice.internals.role = role;
      choice.internals.states.delete(role === 'radio' ? 'checkbox' : 'radio');
      choice.internals.states.add(role);
    });
  }

  override render() {
    return html`<slot part="prompt" name="prompt"></slot><slot part="choices"></slot>`;
  }
}
