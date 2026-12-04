import logoSrc from '@/assets/bigpicture/footer_logos.png'
import navLogoSrc from '@/assets/bigpicture/bg-logo.png'
import type { ContentConfig } from '@/types/content'

export const contentConfig = {
  // Remove this block (or let `endsAt` pass) to hide the announcement banner.
  // Change `id` to re-show it to users who dismissed it.
  announcement: {
    id: '2026-09-work-in-progress',
    html: '<p>This service is still under development. Please use the <a href="https://datasets.bigpicture.eu">https://datasets.bigpicture.eu</a> as the main source of information.</p>',
    variant: 'info',
    dismissible: true,
    startsAt: null,
    endsAt: null,
  },
  navLogo: {
    src: navLogoSrc,
    alt: 'Bigpicture Discovery',
  },
  footer: {
    links: [
      { label: 'About', href: 'https://discovery.bigpicture.eu' },
      { label: 'Datasets', href: 'https://datasets.bigpicture.eu' },
      {
        label: 'Privacy policy',
        href: 'https://bigpicture.eu/bigpicture-privacy-notice',
        external: true,
      },
    ],
    contact: { email: 'support@bigpicture.eu' },
    fundingText:
      "This project has received funding from the Innovative Medicines Initiative 2 Joint Undertaking under grant agreement No 945358. This Joint Undertaking receives support from the European Union's Horizon 2020 research and innovation program and EFPIA. www.imi.europa.eu",
    logoSrc,
    logoAlt: 'Logos of BigPicture project partners including EU, IMI, and EFPIA',
  },
  help: {
    sections: [
      {
        id: 'help-filters',
        title: 'How the filters work together',
        html: `<p>When you apply the filters in the dropdown lists, the search combines them in two different ways:</p>
<p><strong>1. Selecting multiple values in the same field:</strong><br>If you select several values within one filter field, the search uses OR logic.<br><em>Example:</em> Selecting <em>Liver</em> and <em>Kidney</em> from the Anatomical Site dropdown will return records related to Liver, Kidney, or both.</p>
<p><strong>2. Combining filters from different fields:</strong><br>When you apply filters in different fields, the search uses AND logic.<br><em>Example:</em> If you select Anatomical Site = <em>Liver</em> and Staining Procedure = <em>H&amp;E stain</em>, the results will only include records that match both criteria.</p>`,
      },
      {
        id: 'help-snomed',
        title: 'The hierarchical SNOMED CT terms',
        html: `<p>The fields <strong>Staining procedure</strong>, <strong>Staining substance</strong>, and <strong>Diagnosis</strong> use SNOMED CT, which organizes concepts in a hierarchy from broad to more specific terms. When a broad term is selected, records coded with any of its more specific subtypes are automatically included.</p>
<p><em>Example:</em> When selecting <em>adenocarcinoma</em> from the Diagnosis dropdown, the search also returns records coded with <em>adenocarcinoma morphologic abnormality</em> as it is one of the subtypes of adenocarcinoma.</p>`,
      },
    ],
  },
  search: {
    filterHintHtml:
      'The fields display available values and the number of matching images. Selecting multiple values within the same field uses OR logic, while selections across different fields use AND logic. For more information, click the <strong>?</strong> Help icon in the top-right corner.',
    scopeStatus: {
      clinical: {
        heading: 'Clinical search',
        description: 'Search clinical images only.',
        emptyResults: 'Start by selecting filters to search clinical images.',
        observationHint: 'Applies to the Diagnosis filter.',
      },
      non_clinical: {
        heading: 'Non-clinical search',
        description: 'Search non-clinical images only.',
        emptyResults: 'Start by selecting filters to search non-clinical images.',
        observationHint: 'Applies to the Finding filter.',
      },
    },
    scopeChange: {
      pending: 'Checking your selections for {scope} images...',
      failed: 'Could not check your selections for {scope} images. Try again.',
      removedFull: 'Removed because they are not available for {scope} images: {list}.',
      removedCollapsed:
        'Removed {count} selections that are not available for {scope} images: {list}.',
      showDetails: 'Show details',
      hideDetails: 'Hide details',
      dismissLabel: 'Dismiss notice',
    },
  },
  aiSearch: {
    label: 'Describe your search',
    marker: 'AI-assisted',
    placeholder: 'e.g. Images of lung tissue from men aged 18 to 30',
    helper: 'The text is interpreted by AI. Check the filters below.',
    divider: 'or set filters manually',
    applyLabel: 'Apply',
    cancelLabel: 'Cancel',
    dismissLabel: 'Dismiss message',
    loading: 'Interpreting your search…',
    switchedNote: 'Switched to {tab}.',
    removedNote: 'Removed filters that are not available there: {fields}.',
    notUnderstood:
      'Could not turn this into filters. Try naming a field, for example sex, age or anatomical site.',
    mixedScope:
      'This combines clinical and non-clinical fields. Clear the filters of one kind first, or search them separately.',
    error: 'The search could not be interpreted right now. Try again or set filters manually.',
  },
} satisfies ContentConfig
