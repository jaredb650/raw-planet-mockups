/**
 * Every editable page of the public site, described for the Website & legal
 * editor. Labels are written for the studio owner, not for developers: say
 * what the thing is and where a visitor sees it.
 *
 * `region` values match `data-cms="…"` markers on the public pages, which is
 * how the live preview scrolls to (and outlines) the part being edited.
 */
import { FAQ_CATEGORIES } from "@/content/site";
import type { Doc, Field, TokenDef } from "./schema";

const THEME_OPTIONS = [
  { value: "production", label: "Music Production" },
  { value: "dj", label: "Learn to DJ" },
  { value: "wellness", label: "Sound Meditation" },
];

/** Live values available inside FAQ questions and answers (see components/site/faq.ts). */
export const FAQ_TOKENS: TokenDef[] = [
  { token: "{{cancellation}}", label: "Free-cancellation cutoff" },
  { token: "{{durations}}", label: "Session lengths" },
  { token: "{{capacity}}", label: "Group sizes" },
  { token: "{{ages}}", label: "Age rules" },
  { token: "{{locations}}", label: "Studio areas" },
  { token: "{{bring}}", label: "What to bring" },
  { token: "{{experienceSummaries}}", label: "What each experience is" },
  { token: "{{productionName}}", label: "Music production name" },
  { token: "{{djName}}", label: "DJ experience name" },
  { token: "{{wellnessName}}", label: "Meditation name" },
];

/** Live values available inside policy text (see app/(site)/policies/page.tsx). */
export const POLICY_TOKENS: TokenDef[] = [
  { token: "{{legalName}}", label: "Legal business name" },
  { token: "{{businessName}}", label: "Business name" },
  { token: "{{contactEmail}}", label: "Contact email" },
  { token: "{{city}}", label: "City" },
  { token: "{{rescheduleLimit}}", label: "How many times guests can reschedule" },
];

const titleDescFields = (titleLabel: string, descLabel: string): Field[] => [
  { kind: "text", path: "title", label: titleLabel, required: true, maxLength: 100 },
  { kind: "textarea", path: "description", label: descLabel, required: true, maxLength: 500, rows: 2 },
];

const pageHeader = (prefix: string, opts: { eyebrow?: boolean; ledeMax?: number; titleMax?: number } = {}): Field[] => [
  ...(opts.eyebrow === false
    ? []
    : ([{ kind: "text", path: `${prefix}.eyebrow`, label: "Small label above the title", required: true, maxLength: 80 }] as Field[])),
  { kind: "text", path: `${prefix}.title`, label: "Page title", required: true, maxLength: opts.titleMax ?? 100 },
  { kind: "textarea", path: `${prefix}.lede`, label: "Intro text under the title", required: true, maxLength: opts.ledeMax ?? 600, rows: 3 },
];

const clauseFields: Field[] = [
  { kind: "text", path: "heading", label: "Heading", required: true, maxLength: 160 },
  { kind: "textarea", path: "body", label: "Wording", required: true, maxLength: 6000, rows: 5 },
];

function waiverGroups(lang: "en" | "es"): Doc["groups"] {
  const L = lang === "en" ? "English" : "Spanish";
  return [
    {
      id: `${lang}-intro`,
      variant: lang,
      title: "Title & opening line",
      about: `What guests read first, in ${L}.`,
      region: "waiver.intro",
      fields: [
        { kind: "text", path: `${lang}.title`, label: "Waiver title", required: true, maxLength: 160 },
        { kind: "textarea", path: `${lang}.intro`, label: "Opening line", required: true, maxLength: 1000, rows: 3 },
      ],
    },
    {
      id: `${lang}-clauses`,
      variant: lang,
      title: "What guests agree to",
      about: "The main clauses, in the order guests read them.",
      region: "waiver.clauses",
      fields: [
        {
          kind: "list",
          path: `${lang}.sections`,
          label: "Clauses",
          itemNoun: "clause",
          titleField: "heading",
          fields: clauseFields,
          blank: { heading: "", body: "" },
          minItems: 1,
          maxItems: 20,
        },
      ],
    },
    {
      id: `${lang}-recording`,
      variant: lang,
      title: "Photos & recording (optional for guests)",
      about: "Guests can take part without agreeing to this one.",
      region: "waiver.recording",
      fields: [
        { kind: "text", path: `${lang}.recording.heading`, label: "Heading", required: true, maxLength: 160 },
        { kind: "textarea", path: `${lang}.recording.body`, label: "Wording", required: true, maxLength: 6000, rows: 5 },
      ],
    },
    {
      id: `${lang}-minor`,
      variant: lang,
      title: "Signing for a child",
      about: "What a parent or guardian confirms when they sign for someone under 18.",
      region: "waiver.minor",
      fields: [
        { kind: "text", path: `${lang}.minor.heading`, label: "Heading", required: true, maxLength: 160 },
        { kind: "textarea", path: `${lang}.minor.body`, label: "Wording", required: true, maxLength: 6000, rows: 4 },
      ],
    },
    {
      id: `${lang}-labels`,
      variant: lang,
      title: "Tick-box wording",
      about: "The text next to the boxes guests tick before signing.",
      region: "waiver.form",
      fields: [
        { kind: "text", path: `${lang}.agreeLabel`, label: "“I agree” box (required to sign)", required: true, maxLength: 400 },
        { kind: "text", path: `${lang}.recordingLabel`, label: "Photos & recording box (optional)", required: true, maxLength: 400 },
        { kind: "textarea", path: `${lang}.recordingHint`, label: "Small note under the photos & recording box", required: true, maxLength: 300, rows: 2 },
      ],
    },
  ];
}

export const DOCS: Doc[] = [
  /* ------------------------------------------------------------------ */
  {
    id: "home",
    title: "Home page",
    blurb: "The big photo and headline, section headings, gift card and community blurbs.",
    category: "pages",
    icon: "home",
    section: "home",
    scopes: [],
    pages: [{ path: "/", label: "Home page" }],
    groups: [
      {
        id: "hero",
        title: "Top of the page",
        about: "The first thing visitors see: the big photo, headline and two buttons.",
        region: "home.hero",
        fields: [
          { kind: "text", path: "heroTitle", label: "Headline", required: true, maxLength: 120 },
          { kind: "text", path: "heroTitleAccent", label: "Headline, second part", hint: "Shown in the highlight color. Leave empty for a one-part headline.", maxLength: 120 },
          { kind: "text", path: "heroPrimaryCta", label: "Main button", required: true, maxLength: 60, half: true },
          { kind: "text", path: "heroSecondaryCta", label: "Second button", required: true, maxLength: 60, half: true },
          { kind: "text", path: "heroStatLengthValue", label: "Quick fact 1", required: true, maxLength: 40, half: true },
          { kind: "text", path: "heroStatLengthLabel", label: "Quick fact 1, small text", required: true, maxLength: 60, half: true },
          { kind: "text", path: "heroStatLangValue", label: "Quick fact 2", required: true, maxLength: 40, half: true },
          { kind: "text", path: "heroStatLangLabel", label: "Quick fact 2, small text", required: true, maxLength: 60, half: true },
          {
            kind: "photo",
            path: "heroMainPhoto",
            label: "Background photo",
            hint: "Fills the whole top of the page. Click the photo to choose what stays in view on a computer and on a phone.",
            deviceFocal: "50% 24%",
          },
        ],
      },
      {
        id: "experiences",
        title: "Experiences heading",
        region: "home.experiences",
        fields: [
          { kind: "text", path: "experiencesTitle", label: "Heading", required: true, maxLength: 80, half: true },
          { kind: "text", path: "experiencesTitleAccent", label: "Highlighted word", maxLength: 80, half: true },
        ],
        note: { text: "The experience cards, prices and photos are edited under", href: "/admin/experiences", linkLabel: "Experiences" },
      },
      {
        id: "reviews",
        title: "Reviews section",
        region: "home.reviews",
        fields: [
          { kind: "text", path: "reviewsTitle", label: "Heading", required: true, maxLength: 80, half: true },
          { kind: "text", path: "reviewsTitleAccent", label: "Highlighted word", maxLength: 80, half: true },
          { kind: "text", path: "reelEyebrow", label: "Label above the video", required: true, maxLength: 80 },
          { kind: "text", path: "reelNote", label: "Caption under the video", required: true, maxLength: 200 },
        ],
        note: { text: "Which reviews appear is managed under", href: "/admin/reviews", linkLabel: "Reviews" },
      },
      {
        id: "booking",
        title: "Booking section",
        region: "home.booking",
        fields: [
          { kind: "text", path: "bookingTitle", label: "Heading", required: true, maxLength: 80, half: true },
          { kind: "text", path: "bookingTitleAccent", label: "Highlighted word", maxLength: 80, half: true },
          { kind: "textarea", path: "bookingIntro", label: "Intro text", required: true, maxLength: 500, rows: 3 },
        ],
      },
      {
        id: "extras",
        title: "Gift cards & groups cards",
        about: "The two side-by-side cards below the booking calendar.",
        region: "home.extras",
        fields: [
          { kind: "text", path: "giftTitle", label: "Gift card: title", required: true, maxLength: 80 },
          { kind: "textarea", path: "giftBody", label: "Gift card: description", required: true, maxLength: 400, rows: 2 },
          { kind: "lines", path: "giftChips", label: "Gift card: highlights", hint: "One per line, up to 8. Shown as small tags.", rows: 3 },
          { kind: "text", path: "giftCta", label: "Gift card: button", required: true, maxLength: 60 },
          { kind: "text", path: "groupsTitle", label: "Groups: title", required: true, maxLength: 80 },
          { kind: "textarea", path: "groupsBody", label: "Groups: description", required: true, maxLength: 400, rows: 2 },
        ],
      },
      {
        id: "community",
        title: "Community events section",
        region: "home.community",
        fields: [
          { kind: "text", path: "communityTitle", label: "Heading", required: true, maxLength: 80, half: true },
          { kind: "text", path: "communityTitleAccent", label: "Highlighted word", maxLength: 80, half: true },
          { kind: "textarea", path: "communityBody", label: "Description", required: true, maxLength: 500, rows: 3 },
          { kind: "text", path: "communityEmptyTitle", label: "When no meetup is scheduled: title", required: true, maxLength: 160 },
          { kind: "text", path: "communityEmptyBody", label: "When no meetup is scheduled: text", required: true, maxLength: 240 },
        ],
        note: { text: "Individual events are added under", href: "/admin/events", linkLabel: "Events" },
      },
      {
        id: "faq",
        title: "Questions section heading",
        region: "home.faq",
        fields: [
          { kind: "text", path: "faqTitle", label: "Heading", required: true, maxLength: 80, half: true },
          { kind: "text", path: "faqTitleAccent", label: "Highlighted part", maxLength: 80, half: true },
        ],
        note: { text: "Choose which questions show on the Home page under", href: "/admin/content/faq", linkLabel: "Questions & answers" },
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "about",
    title: "About & hosts",
    blurb: "Alex's bio and photos, co-hosts, and the studio story.",
    category: "pages",
    icon: "customers",
    section: "host",
    scopes: [],
    pages: [
      { path: "/about", label: "About page" },
      { path: "/", label: "Home page" },
    ],
    groups: [
      {
        id: "profile",
        title: "Host bio & photos",
        about: "Shown at the top of the About page and in the “Your host” section of the Home page.",
        region: "host.profile",
        fields: [
          { kind: "text", path: "eyebrow", label: "Small label above the headline", required: true, maxLength: 60 },
          { kind: "text", path: "intro", label: "Headline", required: true, maxLength: 120 },
          { kind: "paragraphs", path: "paragraphs", label: "Bio", hint: "Leave an empty line between paragraphs.", required: true, rows: 8 },
          { kind: "photo", path: "photo", label: "Main photo", portrait: true },
          { kind: "photo", path: "secondaryPhoto", label: "Second photo (About page only)", optional: true },
          { kind: "text", path: "moreLinkLabel", label: "Link under the bio on the Home page", required: true, maxLength: 80 },
        ],
      },
      {
        id: "names",
        title: "Host name & title",
        about: "Used in page titles, search results and review headings.",
        fields: [
          { kind: "text", path: "name", label: "Everyday name", hint: "For example “Alex Gentil”.", required: true, maxLength: 80, half: true },
          { kind: "text", path: "fullName", label: "Full name", required: true, maxLength: 120, half: true },
          { kind: "text", path: "jobTitle", label: "Role", hint: "For example “DJ, music producer and audio engineer”.", required: true, maxLength: 140 },
        ],
      },
      {
        id: "credits",
        title: "Background facts",
        about: "The short label-and-detail rows under the bio (Worked with, Styles…).",
        region: "host.credits",
        page: "/about",
        fields: [
          { kind: "text", path: "yearsValue", label: "Big number", hint: "For example “10+”.", maxLength: 30, half: true },
          { kind: "text", path: "yearsLabel", label: "What the number means", maxLength: 60, half: true },
          {
            kind: "list",
            path: "credits",
            label: "Rows",
            itemNoun: "row",
            titleField: "label",
            inline: true,
            fields: [
              { kind: "text", path: "label", label: "Label", required: true, maxLength: 80, placeholder: "Worked with" },
              { kind: "text", path: "value", label: "Details", required: true, maxLength: 400, placeholder: "Names, styles, languages…" },
            ],
            blank: { label: "", value: "" },
            maxItems: 12,
          },
        ],
      },
      {
        id: "cohosts",
        title: "Co-hosts",
        about: "Each co-host gets a card on the About page.",
        region: "host.cohosts",
        page: "/about",
        fields: [
          {
            kind: "list",
            path: "coHosts",
            label: "Co-hosts",
            itemNoun: "co-host",
            titleField: "name",
            keyField: "id",
            autoKey: true,
            fields: [
              { kind: "text", path: "name", label: "Name", required: true, maxLength: 100, half: true },
              { kind: "text", path: "role", label: "Role", maxLength: 120, half: true, placeholder: "Producer & engineer" },
              { kind: "select", path: "experienceTheme", label: "Helps with", options: THEME_OPTIONS },
              { kind: "paragraphs", path: "paragraphs", label: "Bio", hint: "Leave an empty line between paragraphs.", rows: 5 },
              { kind: "photo", path: "photo", label: "Photo", optional: true, portrait: true, compact: true },
            ],
            blank: { name: "", role: "", experienceTheme: "production", paragraphs: [], photo: null },
            maxItems: 20,
          },
          { kind: "number", path: "unlistedCoHosts.production", label: "Extra Music Production co-hosts without a bio yet", min: 0, max: 20 },
          { kind: "number", path: "unlistedCoHosts.dj", label: "Extra Learn to DJ co-hosts without a bio yet", min: 0, max: 20 },
          { kind: "number", path: "unlistedCoHosts.wellness", label: "Extra Sound Meditation co-hosts without a bio yet", min: 0, max: 20 },
        ],
      },
      {
        id: "story",
        title: "Studio story",
        about: "The “Why Raw Planet?” section on the About page.",
        region: "host.story",
        page: "/about",
        fields: [
          { kind: "text", path: "whyTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "whyLead", label: "Opening paragraph (larger text)", maxLength: 1000, rows: 4 },
          { kind: "paragraphs", path: "whyBody", label: "More paragraphs", hint: "Leave an empty line between paragraphs.", rows: 4 },
        ],
      },
      {
        id: "closing",
        title: "Bottom of the About page",
        region: "host.closing",
        page: "/about",
        fields: [
          { kind: "text", path: "reviewsHeading", label: "Heading above guest quotes", required: true, maxLength: 120 },
          { kind: "text", path: "followHeading", label: "Heading above social links", required: true, maxLength: 120 },
          { kind: "text", path: "bookCtaLabel", label: "Button", required: true, maxLength: 80 },
        ],
        note: { text: "The social links themselves are edited under", href: "/admin/content/brand", linkLabel: "Brand & links" },
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "experiences",
    title: "Experiences page",
    blurb: "Title and intro of the page that compares all experiences.",
    category: "pages",
    icon: "experiences",
    section: "pages",
    scopes: ["experiences"],
    pages: [{ path: "/experiences", label: "Experiences page" }],
    groups: [
      {
        id: "header",
        title: "Top of the page",
        region: "pages.experiences.header",
        fields: pageHeader("experiences"),
        note: { text: "Each experience's own description, price and photos are edited under", href: "/admin/experiences", linkLabel: "Experiences" },
      },
      {
        id: "cta",
        title: "“Not sure which one?” banner",
        about: "The colored band at the bottom of the page.",
        region: "pages.experiences.cta",
        fields: [
          { kind: "text", path: "experiences.ctaTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "experiences.ctaBody", label: "Text", required: true, maxLength: 400, rows: 2 },
          { kind: "text", path: "experiences.ctaButton", label: "Button", required: true, maxLength: 60 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "groups",
    title: "Groups & private events",
    blurb: "Intro, photo, occasion ideas and the how-it-works steps.",
    category: "pages",
    icon: "inquiries",
    section: "pages",
    scopes: ["groups"],
    pages: [{ path: "/groups", label: "Groups page" }],
    groups: [
      {
        id: "header",
        title: "Top of the page",
        region: "pages.groups.header",
        fields: [...pageHeader("groups"), { kind: "photo", path: "groups.photo", label: "Photo", compact: true }],
      },
      {
        id: "rates",
        title: "Note under the private prices",
        region: "pages.groups.rates",
        fields: [{ kind: "textarea", path: "groups.ratesFootnote", label: "Small print", required: true, maxLength: 600, rows: 4 }],
        note: { text: "The private prices themselves come from", href: "/admin/experiences", linkLabel: "Experiences" },
      },
      {
        id: "occasions",
        title: "Occasion ideas",
        about: "The “Made for” cards: birthdays, team building and so on.",
        region: "pages.groups.occasions",
        fields: [
          { kind: "text", path: "groups.occasionsTitle", label: "Heading", required: true, maxLength: 80 },
          {
            kind: "list",
            path: "groups.occasions",
            label: "Cards",
            itemNoun: "card",
            titleField: "title",
            fields: [
              { kind: "text", path: "title", label: "Title", required: true, maxLength: 100 },
              { kind: "textarea", path: "description", label: "Description", required: true, maxLength: 400, rows: 2 },
              { kind: "select", path: "theme", label: "Color", options: THEME_OPTIONS.map((o) => ({ ...o, label: `${o.label} color` })) },
            ],
            blank: { title: "", description: "", theme: "production" },
            maxItems: 12,
          },
        ],
      },
      {
        id: "steps",
        title: "How an inquiry works",
        about: "The numbered steps next to the inquiry form.",
        region: "pages.groups.steps",
        fields: [
          { kind: "text", path: "groups.stepsTitle", label: "Heading", required: true, maxLength: 100 },
          {
            kind: "list",
            path: "groups.steps",
            label: "Steps",
            itemNoun: "step",
            titleField: "title",
            fields: titleDescFields("Step", "Description"),
            blank: { title: "", description: "" },
            maxItems: 8,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "events",
    title: "Community events page",
    blurb: "Intro, photo and “what happens at a meetup”.",
    category: "pages",
    icon: "events",
    section: "pages",
    scopes: ["events"],
    pages: [{ path: "/events", label: "Events page" }],
    groups: [
      {
        id: "header",
        title: "Top of the page",
        region: "pages.events.header",
        fields: [...pageHeader("events"), { kind: "photo", path: "events.photo", label: "Photo", compact: true }],
        note: { text: "The events themselves are added under", href: "/admin/events", linkLabel: "Events" },
      },
      {
        id: "what",
        title: "What happens at a meetup",
        region: "pages.events.what",
        fields: [
          { kind: "text", path: "events.whatHappensTitle", label: "Heading", required: true, maxLength: 100 },
          {
            kind: "list",
            path: "events.whatHappens",
            label: "Points",
            itemNoun: "point",
            titleField: "title",
            fields: titleDescFields("Title", "Description"),
            blank: { title: "", description: "" },
            maxItems: 8,
          },
        ],
      },
      {
        id: "cta",
        title: "Banner at the bottom",
        region: "pages.events.cta",
        fields: [
          { kind: "text", path: "events.ctaTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "events.ctaBody", label: "Text", required: true, maxLength: 400, rows: 2 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "contact",
    title: "Contact page",
    blurb: "Intro text and the short notes beside the contact form.",
    category: "pages",
    icon: "mail",
    section: "pages",
    scopes: ["contact"],
    pages: [{ path: "/contact", label: "Contact page" }],
    groups: [
      { id: "header", title: "Top of the page", region: "pages.contact.header", fields: pageHeader("contact", { eyebrow: false }) },
      {
        id: "side",
        title: "Notes beside the form",
        region: "pages.contact.side",
        fields: [
          { kind: "textarea", path: "contact.alreadyBookedBody", label: "“Already booked?” note", required: true, maxLength: 400, rows: 2 },
          { kind: "textarea", path: "contact.groupsBody", label: "“Planning for a group?” note", required: true, maxLength: 400, rows: 2 },
          { kind: "textarea", path: "contact.studioNote", label: "Studio address note", required: true, maxLength: 400, rows: 2 },
        ],
        note: { text: "The email address and social links are edited under", href: "/admin/content/brand", linkLabel: "Brand & links" },
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "gift-cards",
    title: "Gift cards page",
    blurb: "Title, intro and the “gift a set time” box.",
    category: "pages",
    icon: "gift",
    section: "pages",
    scopes: ["giftCards"],
    pages: [{ path: "/gift-cards", label: "Gift cards page" }],
    groups: [
      { id: "header", title: "Top of the page", region: "pages.giftCards.header", fields: pageHeader("giftCards", { ledeMax: 500, titleMax: 120 }) },
      {
        id: "time",
        title: "“Rather gift a set time?” box",
        region: "pages.giftCards.time",
        fields: [
          { kind: "text", path: "giftCards.giftTimeTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "giftCards.giftTimeBody", label: "Text", required: true, maxLength: 500, rows: 3 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "reviews",
    title: "Reviews page",
    blurb: "Title, intro, the video request and the closing banner.",
    category: "pages",
    icon: "reviews",
    section: "pages",
    scopes: ["reviews"],
    pages: [{ path: "/reviews", label: "Reviews page" }],
    groups: [
      {
        id: "header",
        title: "Top of the page",
        region: "pages.reviews.header",
        fields: pageHeader("reviews", { eyebrow: false, ledeMax: 500 }),
        note: { text: "The reviews themselves are approved and edited under", href: "/admin/reviews", linkLabel: "Reviews" },
      },
      {
        id: "video",
        title: "“Been to a session?” box",
        about: "Asks past guests for a short video. Shown next to the videos.",
        region: "pages.reviews.video",
        fields: [
          { kind: "text", path: "reviews.videoAskTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "reviews.videoAskBody", label: "Text", required: true, maxLength: 500, rows: 3 },
        ],
      },
      {
        id: "cta",
        title: "Banner at the bottom",
        region: "pages.reviews.cta",
        fields: [
          { kind: "text", path: "reviews.ctaTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "reviews.ctaBody", label: "Text", required: true, maxLength: 400, rows: 2 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "booking",
    title: "Booking pages",
    blurb: "The headings on “Book a session” and “Manage your booking”.",
    category: "pages",
    icon: "calendar",
    section: "pages",
    scopes: ["book", "manage"],
    pages: [
      { path: "/book", label: "Book a session" },
      { path: "/manage", label: "Manage your booking" },
    ],
    groups: [
      { id: "book", title: "Book a session", region: "pages.book.header", page: "/book", fields: pageHeader("book", { ledeMax: 500, titleMax: 120 }) },
      { id: "manage", title: "Manage your booking", region: "pages.manage.header", page: "/manage", fields: pageHeader("manage", { ledeMax: 500, titleMax: 120 }) },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "faq",
    title: "Questions & answers",
    blurb: "Every FAQ, and which ones also show on the Home page.",
    category: "pages",
    icon: "help",
    section: "faq",
    scopes: [],
    pages: [
      { path: "/faq", label: "FAQ page" },
      { path: "/", label: "Home page" },
    ],
    groups: [
      {
        id: "entries",
        title: "Questions",
        about: "Open a question to edit it. Tick “Also show on the Home page” for the handful visitors ask most.",
        region: "faq.entries",
        fields: [
          {
            kind: "list",
            path: "entries",
            label: "Questions",
            itemNoun: "question",
            titleField: "q",
            keyField: "id",
            autoKey: true,
            filterBy: { path: "category", options: FAQ_CATEGORIES.map((c) => ({ value: c.id, label: c.title })) },
            fields: [
              { kind: "text", path: "q", label: "Question", required: true, maxLength: 300 },
              { kind: "textarea", path: "a", label: "Answer", required: true, maxLength: 3000, rows: 4, tokens: FAQ_TOKENS },
              { kind: "select", path: "category", label: "Topic", options: FAQ_CATEGORIES.map((c) => ({ value: c.id, label: c.title })) },
              { kind: "toggle", path: "home", label: "Also show on the Home page" },
            ],
            blank: { category: "experiences", q: "", a: "", home: false },
            maxItems: 80,
          },
        ],
      },
      {
        id: "header",
        title: "Top of the FAQ page",
        region: "faq.header",
        fields: [
          { kind: "text", path: "title", label: "Page title", required: true, maxLength: 120 },
          { kind: "textarea", path: "lede", label: "Intro text under the title", required: true, maxLength: 500, rows: 2 },
        ],
      },
      {
        id: "ask",
        title: "“Still wondering?” banner",
        about: "The colored band at the bottom of the FAQ page.",
        region: "faq.ask",
        fields: [
          { kind: "text", path: "askTitle", label: "Heading", required: true, maxLength: 120 },
          { kind: "textarea", path: "askBody", label: "Text", required: true, maxLength: 500, rows: 2 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "policies",
    title: "Policies & terms",
    blurb: "Cancellations, gift card terms, Terms of Service, Privacy, Cookies, Accessibility.",
    category: "legal",
    icon: "shield",
    section: "policies",
    scopes: [],
    legal: true,
    pages: [{ path: "/policies", label: "Policies page" }],
    groups: [
      {
        id: "sections",
        title: "Policies",
        about: "Each policy is its own section on the page. Open one to edit its wording.",
        fields: [
          {
            kind: "list",
            path: "sections",
            label: "Policies",
            itemNoun: "policy",
            titleField: "title",
            keyField: "id",
            itemRegion: (item) => (typeof item.id === "string" && item.id ? `policies.section.${item.id}` : undefined),
            fields: [
              { kind: "text", path: "title", label: "Heading", required: true, maxLength: 140 },
              { kind: "text", path: "navLabel", label: "Short name in the page menu", required: true, maxLength: 80 },
              { kind: "richtext", path: "body", label: "Wording", maxLength: 25000, rows: 14, tokens: POLICY_TOKENS },
              {
                kind: "toggle",
                path: "showCancellationTable",
                label: "Show the free-cancellation table",
                hint: "Filled in automatically from each experience's cancellation cutoff.",
              },
              { kind: "toggle", path: "showCookiesTable", label: "Show the cookie table" },
              {
                kind: "toggle",
                path: "showContactBox",
                label: "Show the business contact box",
                hint: "Legal name, mailing address, email and phone from your settings.",
              },
            ],
            blank: { id: "", navLabel: "New policy", title: "New policy", body: "" },
            minItems: 1,
            maxItems: 25,
          },
        ],
      },
      {
        id: "header",
        title: "Top of the page",
        region: "policies.header",
        fields: [
          { kind: "text", path: "title", label: "Page title", required: true, maxLength: 120 },
          { kind: "textarea", path: "lede", label: "Intro text under the title", required: true, maxLength: 600, rows: 3 },
        ],
      },
      {
        id: "cookies",
        title: "Cookie table",
        about: "The list of cookies and similar tools the site uses, shown in the Cookie policy.",
        region: "policies.cookies",
        fields: [
          {
            kind: "list",
            path: "cookiesTable",
            label: "Rows",
            itemNoun: "row",
            titleField: "technology",
            fields: [
              { kind: "text", path: "technology", label: "Name", required: true, maxLength: 120, placeholder: "Stripe Checkout" },
              { kind: "textarea", path: "purpose", label: "What it is for", required: true, maxLength: 500, rows: 2 },
              { kind: "text", path: "type", label: "Category", required: true, maxLength: 120, placeholder: "Strictly necessary" },
            ],
            blank: { technology: "", purpose: "", type: "" },
            maxItems: 25,
          },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "waiver",
    title: "Guest waiver",
    blurb: "The agreement guests sign before a session, in English and Spanish.",
    category: "legal",
    icon: "sign",
    section: "waiver",
    scopes: [],
    legal: true,
    pages: [{ path: "/waiver/preview", label: "Waiver signing page" }],
    variants: [
      { id: "en", label: "English", query: "lang=en" },
      { id: "es", label: "Español", query: "lang=es" },
    ],
    groups: [...waiverGroups("en"), ...waiverGroups("es")],
  },

  /* ------------------------------------------------------------------ */
  {
    id: "brand",
    title: "Brand, contact & links",
    blurb: "Business name, contact email, footer text and social links.",
    category: "sitewide",
    icon: "link",
    section: "business",
    scopes: [],
    pages: [
      { path: "/contact", label: "Contact page" },
      { path: "/", label: "Home page" },
      { path: "/policies", label: "Policies page" },
      { path: "/reviews", label: "Reviews page" },
    ],
    alsoUsedIn: ["every email the site sends to guests", "Google and other search results"],
    groups: [
      {
        id: "contact",
        title: "Contact email",
        about: "Where guests write to you. Shown on the Contact page, in the footer of every page, and used as the reply address on emails.",
        region: "business.contact",
        page: "/contact",
        fields: [{ kind: "email", path: "contactEmail", label: "Public contact email", required: true }],
      },
      {
        id: "social",
        title: "Social links",
        about: "Shown in the footer and on the Contact and About pages. Leave one empty to hide it.",
        region: "business.social",
        page: "/contact",
        fields: [
          { kind: "url", path: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/…" },
          { kind: "url", path: "soundcloud", label: "SoundCloud", placeholder: "https://soundcloud.com/…" },
          { kind: "url", path: "facebook", label: "Facebook", placeholder: "https://www.facebook.com/…" },
          { kind: "url", path: "meetupGroupUrl", label: "Meetup group", hint: "Also used for the “Join us on Meetup” buttons.", placeholder: "https://www.meetup.com/…" },
          { kind: "url", path: "website", label: "Alex's own website", placeholder: "https://…" },
          {
            kind: "list",
            path: "extraLinks",
            label: "More links",
            itemNoun: "link",
            titleField: "label",
            inline: true,
            fields: [
              { kind: "text", path: "label", label: "Name", required: true, maxLength: 60, placeholder: "TikTok, YouTube, Spotify…" },
              { kind: "url", path: "url", label: "Link", required: true, placeholder: "https://…" },
            ],
            blank: { label: "", url: "" },
            maxItems: 12,
          },
        ],
      },
      {
        id: "footer",
        title: "Footer",
        about: "The dark band at the bottom of every page.",
        region: "business.footer",
        page: "/",
        fields: [
          { kind: "textarea", path: "footerTagline", label: "One-line description", required: true, maxLength: 300, rows: 2 },
          { kind: "text", path: "footerLangNote", label: "Languages note", maxLength: 80, placeholder: "English & Español" },
        ],
      },
      {
        id: "identity",
        title: "Business names",
        about: "The legal name appears in the footer copyright line, in the policies and in emails.",
        region: "business.legal",
        page: "/policies",
        fields: [
          { kind: "text", path: "name", label: "Business name", required: true, maxLength: 120 },
          { kind: "text", path: "shortName", label: "Short name", hint: "Used where space is tight.", required: true, maxLength: 80, half: true },
          { kind: "text", path: "city", label: "City", required: true, maxLength: 100, half: true },
          { kind: "text", path: "legalName", label: "Legal name", hint: "Exactly as registered, for example “Raw Planet Media LLC”.", required: true, maxLength: 140 },
        ],
      },
      {
        id: "rating",
        title: "Airbnb rating",
        about: "Your Airbnb score is combined with reviews left on this site to make the star rating shown across the website.",
        region: "business.rating",
        page: "/reviews",
        fields: [
          { kind: "number", path: "airbnbScore", label: "Airbnb average (1 to 5)", min: 1, max: 5, step: 0.01, required: true, half: true },
          { kind: "number", path: "airbnbCount", label: "Number of Airbnb ratings", hint: "Use 0 to count only this site's reviews.", min: 0, max: 100000, step: 1, required: true, half: true },
        ],
      },
    ],
  },
];

const BY_ID = new Map(DOCS.map((d) => [d.id, d]));

export function getDoc(id: string | undefined | null): Doc | undefined {
  return id ? BY_ID.get(id) : undefined;
}

/** Old `?tab=` links from before the editor was split up by page. */
export const LEGACY_TAB_TO_DOC: Record<string, string> = {
  host: "about",
  home: "home",
  pages: "groups",
  faq: "faq",
  policies: "policies",
  waiver: "waiver",
  business: "brand",
};

export const DOC_CATEGORIES: { id: Doc["category"]; title: string; about: string }[] = [
  { id: "pages", title: "Pages", about: "The words and photos on each page of your website." },
  { id: "legal", title: "Legal", about: "Policies visitors can read and the waiver guests sign." },
  { id: "sitewide", title: "Everywhere", about: "Details that appear on every page and in emails." },
];

/** Which editor page owns a marked part of the public site (for "that's edited over there" hints). */
export function docForRegion(region: string, exceptId?: string): Doc | undefined {
  if (region.startsWith("policies.section.")) return exceptId === "policies" ? undefined : BY_ID.get("policies");
  return DOCS.find((d) => d.id !== exceptId && d.groups.some((g) => g.region === region));
}
