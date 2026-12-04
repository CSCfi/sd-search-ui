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
    /** Status line above the filters, keyed by the scope the search currently targets. */
    scopeStatus: { all: string; clinical: string; non_clinical: string }
    /**
     * Message on a locked panel, keyed by the scope id of the LOCKED panel.
     * `{fields}` is replaced by the labels of the filters that cause the lock.
     */
    scopeLocked: { clinical: string; non_clinical: string }
    /**
     * Shown in the results banner when a search returns nothing and some filters have no value
     * in the searched scope. Keyed by the searched scope id.
     */
    noMatchLabel: { clinical: string; non_clinical: string }
    noMatchNote: { clinical: string; non_clinical: string }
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
