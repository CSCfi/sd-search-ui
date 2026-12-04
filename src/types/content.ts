export type AnnouncementVariant = 'info' | 'warning'

/**
 * Every field is optional and may be `null`; omit or null the ones you don't need.
 * The banner is hidden unless both `id` and `html` are set.
 */
export interface AnnouncementConfig {
  /** Changing the id shows the announcement again to users who dismissed it. */
  id?: string | null
  /** Message HTML (may contain links). Comes from trusted repo config. */
  html?: string | null
  /** Defaults to 'info'. */
  variant?: AnnouncementVariant | null
  /** Defaults to true. */
  dismissible?: boolean | null
  /** ISO date/time; announcement is hidden before this. */
  startsAt?: string | null
  /** ISO date/time; announcement is hidden after this. */
  endsAt?: string | null
}

export interface ScopeCopy {
  /** Heading of the frame under the scope tabs. */
  heading: string
  /** Line under the frame heading. */
  description: string
  /** Text of the results area before a search, naming the scope. */
  emptyResults: string
  /** Helper under the observation type switch, naming the filter the switch applies to. */
  observationHint: string
}

export interface ContentConfig {
  announcement?: AnnouncementConfig
  navLogo: {
    src: string
    alt: string
  }
  footer: {
    links: { label: string; href: string; external?: boolean }[]
    contact: { email: string }
    fundingText: string
    logoSrc: string
    logoAlt: string
  }
  help: {
    sections: { id: string; title: string; html: string }[]
  }
  search: {
    filterHintHtml: string
    /** Texts that name the selected scope, keyed by the scope id. */
    scopeStatus: Record<'clinical' | 'non_clinical', ScopeCopy>
    /**
     * Messages of the status slot in the scope frame. Plain text. `{scope}` is replaced by the
     * lowercase scope label, `{count}` by the number of removed selections and `{list}` by the
     * removed fields and values.
     */
    scopeChange: {
      pending: string
      failed: string
      removedFull: string
      removedCollapsed: string
      showDetails: string
      hideDetails: string
      dismissLabel: string
    }
  }
  /** Plain text only. `{tab}` and `{fields}` are replaced in the two note strings. */
  aiSearch: {
    label: string
    marker: string
    placeholder: string
    helper: string
    divider: string
    applyLabel: string
    cancelLabel: string
    dismissLabel: string
    loading: string
    switchedNote: string
    removedNote: string
    notUnderstood: string
    mixedScope: string
    error: string
  }
}
