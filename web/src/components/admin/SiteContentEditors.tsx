"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm, InlineMessage, SubmitButton } from "./ActionForm";
import { Panel } from "./PageHeader";
import { SinglePhotoPicker } from "./PhotoPicker";
import type { FormAction } from "./types";
import {
  instagramHandleFromUrl,
  splitParagraphs,
  type BusinessContent,
  type EditableCoHost,
  type EditablePhoto,
  type ExternalLink,
  type HomeContent,
  type HostContent,
  type HostCredit,
  type OccasionItem,
  type PagesContent,
  type TitleDescItem,
} from "@/lib/site-content";
import a from "./admin.module.css";
import e from "./exp.module.css";
import c from "./content.module.css";

function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  [copy[idx], copy[next]] = [copy[next], copy[idx]];
  return copy;
}

/* ================================================================== */
/* 1. Host & About Editor                                              */
/* ================================================================== */

type DraftCoHost = Omit<EditableCoHost, "paragraphs"> & { bioText: string };

export function HostContentEditor({ initial, action }: { initial: HostContent; action: FormAction }) {
  const [eyebrow, setEyebrow] = useState(initial.eyebrow);
  const [intro, setIntro] = useState(initial.intro);
  const [name, setName] = useState(initial.name);
  const [fullName, setFullName] = useState(initial.fullName);
  const [jobTitle, setJobTitle] = useState(initial.jobTitle);
  const [bioText, setBioText] = useState(initial.paragraphs.join("\n\n"));
  const [photo, setPhoto] = useState<EditablePhoto | null>(initial.photo);
  const [secondaryPhoto, setSecondaryPhoto] = useState<EditablePhoto | null>(initial.secondaryPhoto);
  const [credits, setCredits] = useState<HostCredit[]>(initial.credits);
  const [yearsValue, setYearsValue] = useState(initial.yearsValue);
  const [yearsLabel, setYearsLabel] = useState(initial.yearsLabel);
  const [moreLinkLabel, setMoreLinkLabel] = useState(initial.moreLinkLabel);
  const [bookCtaLabel, setBookCtaLabel] = useState(initial.bookCtaLabel);
  const [whyTitle, setWhyTitle] = useState(initial.whyTitle);
  const [whyLead, setWhyLead] = useState(initial.whyLead);
  const [whyBodyText, setWhyBodyText] = useState(initial.whyBody.join("\n\n"));
  const [reviewsHeading, setReviewsHeading] = useState(initial.reviewsHeading);
  const [followHeading, setFollowHeading] = useState(initial.followHeading);
  const [coHosts, setCoHosts] = useState<DraftCoHost[]>(
    initial.coHosts.map((ch) => ({
      id: ch.id,
      name: ch.name,
      role: ch.role,
      experienceTheme: ch.experienceTheme,
      experienceLabel: ch.experienceLabel,
      photo: ch.photo,
      bioText: ch.paragraphs.join("\n\n"),
    })),
  );
  const [unlistedWellness, setUnlistedWellness] = useState(initial.unlistedCoHosts.wellness ?? 0);
  const [unlistedDj, setUnlistedDj] = useState(initial.unlistedCoHosts.dj ?? 0);
  const [unlistedProd, setUnlistedProd] = useState(initial.unlistedCoHosts.production ?? 0);

  const payload = {
    eyebrow,
    intro,
    name,
    fullName,
    jobTitle,
    paragraphs: splitParagraphs(bioText),
    photo: photo ?? initial.photo,
    secondaryPhoto,
    credits: credits.filter((cr) => cr.label.trim() || cr.value.trim()),
    yearsValue,
    yearsLabel,
    moreLinkLabel,
    bookCtaLabel,
    whyTitle,
    whyLead,
    whyBody: splitParagraphs(whyBodyText),
    reviewsHeading,
    followHeading,
    coHosts: coHosts.map((ch) => ({
      id: ch.id,
      name: ch.name,
      role: ch.role,
      experienceTheme: ch.experienceTheme,
      experienceLabel: ch.experienceLabel || undefined,
      paragraphs: splitParagraphs(ch.bioText),
      photo: ch.photo,
    })),
    unlistedCoHosts: {
      ...(unlistedProd > 0 ? { production: unlistedProd } : {}),
      ...(unlistedDj > 0 ? { dj: unlistedDj } : {}),
      ...(unlistedWellness > 0 ? { wellness: unlistedWellness } : {}),
    },
  };

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Panel title="Main host profile (Home & About pages)">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="h-eyebrow">Small label above heading</label>
                <input id="h-eyebrow" className={a.input} value={eyebrow} onChange={(ev) => setEyebrow(ev.target.value)} required />
                <span className={a.hint}>Shown above the heading on the Home and About pages (e.g. “Your host”).</span>
              </div>
              <div className={a.field}>
                <label htmlFor="h-intro">Headline</label>
                <input id="h-intro" className={a.input} value={intro} onChange={(ev) => setIntro(ev.target.value)} required />
                <span className={a.hint}>Big display title on Home & About (e.g. “Hi, I&rsquo;m Alex.”).</span>
              </div>
            </div>

            <div className={a.formRow} style={{ ["--cols" as string]: 3 }}>
              <div className={a.field}>
                <label htmlFor="h-name">Short name</label>
                <input id="h-name" className={a.input} value={name} onChange={(ev) => setName(ev.target.value)} required />
                <span className={a.hint}>Used in experience cards & reviews (e.g. “Alex”).</span>
              </div>
              <div className={a.field}>
                <label htmlFor="h-full">Full name</label>
                <input id="h-full" className={a.input} value={fullName} onChange={(ev) => setFullName(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="h-job">Role / title</label>
                <input id="h-job" className={a.input} value={jobTitle} onChange={(ev) => setJobTitle(ev.target.value)} required />
              </div>
            </div>

            <div className={a.field}>
              <label htmlFor="h-bio">Bio paragraphs</label>
              <textarea
                id="h-bio"
                className={a.textarea}
                rows={7}
                value={bioText}
                onChange={(ev) => setBioText(ev.target.value)}
                required
              />
              <span className={a.hint}>Separate paragraphs with a blank line. Shown on the Home page, About page, and experience pages.</span>
            </div>

            <SinglePhotoPicker
              label="Primary host photo"
              hint="Shown on the Home page, About page, and experience host card."
              value={photo}
              onChange={(next) => next && setPhoto(next)}
              portrait
            />

            <SinglePhotoPicker
              label="Second studio photo (About page)"
              hint="Optional second photo displayed below the main portrait on the About page."
              value={secondaryPhoto}
              onChange={setSecondaryPhoto}
              allowRemove
            />
          </div>
        </div>
      </Panel>

      <Panel
        title="Profile detail rows (Worked with, Styles, Sessions in…)"
        action={
          <button
            type="button"
            className={`${a.btn} ${a.btnSm}`}
            onClick={() => setCredits([...credits, { label: "", value: "" }])}
          >
            + Add row
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={a.form}>
            <p className={a.hint} style={{ marginTop: 0 }}>
              These label/value rows appear right below your bio on both the Home page and About page. Add, edit, reorder, or remove any row.
            </p>
            <div className={c.itemList}>
              {credits.map((row, idx) => (
                <div key={idx} className={c.kvRow}>
                  <input
                    type="text"
                    className={a.input}
                    placeholder="Label (e.g. Worked with)"
                    aria-label={`Row ${idx + 1} label`}
                    value={row.label}
                    onChange={(ev) => {
                      const next = [...credits];
                      next[idx] = { ...row, label: ev.target.value };
                      setCredits(next);
                    }}
                  />
                  <input
                    type="text"
                    className={a.input}
                    placeholder="Details (e.g. Jay Critch, Ron Suno…)"
                    aria-label={`Row ${idx + 1} value`}
                    value={row.value}
                    onChange={(ev) => {
                      const next = [...credits];
                      next[idx] = { ...row, value: ev.target.value };
                      setCredits(next);
                    }}
                  />
                  <div className={a.row}>
                    <button
                      type="button"
                      className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                      disabled={idx === 0}
                      onClick={() => setCredits(moveItem(credits, idx, -1))}
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                      disabled={idx === credits.length - 1}
                      onClick={() => setCredits(moveItem(credits, idx, 1))}
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                      onClick={() => setCredits(credits.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className={a.formRow} style={{ ["--cols" as string]: 4, marginTop: 6 }}>
              <div className={a.field}>
                <label htmlFor="h-yv">About stat value</label>
                <input id="h-yv" className={a.input} value={yearsValue} onChange={(ev) => setYearsValue(ev.target.value)} placeholder="10+" />
              </div>
              <div className={a.field}>
                <label htmlFor="h-yl">About stat label</label>
                <input id="h-yl" className={a.input} value={yearsLabel} onChange={(ev) => setYearsLabel(ev.target.value)} placeholder="Years in the studio" />
              </div>
              <div className={a.field}>
                <label htmlFor="h-more">Home bio link text</label>
                <input id="h-more" className={a.input} value={moreLinkLabel} onChange={(ev) => setMoreLinkLabel(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="h-cta">About CTA button</label>
                <input id="h-cta" className={a.input} value={bookCtaLabel} onChange={(ev) => setBookCtaLabel(ev.target.value)} required />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        title="Co-hosts"
        action={
          <button
            type="button"
            className={`${a.btn} ${a.btnSm}`}
            onClick={() =>
              setCoHosts([
                ...coHosts,
                {
                  id: `cohost-${Date.now()}`,
                  name: "",
                  role: "",
                  experienceTheme: "wellness",
                  experienceLabel: "",
                  bioText: "",
                  photo: null,
                },
              ])
            }
          >
            + Add co-host
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={a.form}>
            <p className={a.hint} style={{ marginTop: 0 }}>
              Co-hosts appear on the About page alongside their photo and bio. You can add new co-hosts anytime.
            </p>
            <div className={c.itemList}>
              {coHosts.map((ch, idx) => (
                <div key={ch.id} className={c.itemCard}>
                  <div className={c.itemHead}>
                    <span className={c.itemTitle}>{ch.name.trim() || `Co-host ${idx + 1}`}</span>
                    <div className={a.row}>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === 0}
                        onClick={() => setCoHosts(moveItem(coHosts, idx, -1))}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === coHosts.length - 1}
                        onClick={() => setCoHosts(moveItem(coHosts, idx, 1))}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                        onClick={() => setCoHosts(coHosts.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className={a.formRow} style={{ ["--cols" as string]: 3 }}>
                    <div className={a.field}>
                      <label>Name</label>
                      <input
                        className={a.input}
                        value={ch.name}
                        required
                        placeholder="e.g. Jordan"
                        onChange={(ev) => {
                          const next = [...coHosts];
                          next[idx] = { ...ch, name: ev.target.value };
                          setCoHosts(next);
                        }}
                      />
                    </div>
                    <div className={a.field}>
                      <label>Role</label>
                      <input
                        className={a.input}
                        value={ch.role}
                        placeholder="e.g. DJ & Turntablist"
                        onChange={(ev) => {
                          const next = [...coHosts];
                          next[idx] = { ...ch, role: ev.target.value };
                          setCoHosts(next);
                        }}
                      />
                    </div>
                    <div className={a.field}>
                      <label>Experience</label>
                      <select
                        className={a.select}
                        value={ch.experienceTheme}
                        onChange={(ev) => {
                          const next = [...coHosts];
                          next[idx] = { ...ch, experienceTheme: ev.target.value };
                          setCoHosts(next);
                        }}
                      >
                        <option value="production">Music Production</option>
                        <option value="dj">Learn to DJ</option>
                        <option value="wellness">Sound Meditation</option>
                      </select>
                    </div>
                  </div>

                  <div className={a.field}>
                    <label>Bio (blank line separates paragraphs)</label>
                    <textarea
                      className={a.textarea}
                      rows={4}
                      value={ch.bioText}
                      onChange={(ev) => {
                        const next = [...coHosts];
                        next[idx] = { ...ch, bioText: ev.target.value };
                        setCoHosts(next);
                      }}
                    />
                  </div>

                  <SinglePhotoPicker
                    label="Co-host photo"
                    value={ch.photo}
                    onChange={(nextPhoto) => {
                      const next = [...coHosts];
                      next[idx] = { ...ch, photo: nextPhoto };
                      setCoHosts(next);
                    }}
                    allowRemove
                    compact
                    portrait
                  />
                </div>
              ))}
            </div>

            <details className={a.disclosure}>
              <summary>Additional co-hosts without bios yet (optional)</summary>
              <div className={a.disclosureBody}>
                <p className={a.hint} style={{ margin: "0 0 10px" }}>
                  If an experience has additional co-hosts whose bios aren&rsquo;t written yet, enter how many to mention on the About page (set to 0 once you add their bio above).
                </p>
                <div className={a.formRow} style={{ ["--cols" as string]: 3 }}>
                  <div className={a.field}>
                    <label htmlFor="u-prod">Music Production</label>
                    <input id="u-prod" type="number" min={0} max={20} className={a.input} value={unlistedProd} onChange={(ev) => setUnlistedProd(Math.max(0, Number(ev.target.value) || 0))} />
                  </div>
                  <div className={a.field}>
                    <label htmlFor="u-dj">Learn to DJ</label>
                    <input id="u-dj" type="number" min={0} max={20} className={a.input} value={unlistedDj} onChange={(ev) => setUnlistedDj(Math.max(0, Number(ev.target.value) || 0))} />
                  </div>
                  <div className={a.field}>
                    <label htmlFor="u-well">Sound Meditation</label>
                    <input id="u-well" type="number" min={0} max={20} className={a.input} value={unlistedWellness} onChange={(ev) => setUnlistedWellness(Math.max(0, Number(ev.target.value) || 0))} />
                  </div>
                </div>
              </div>
            </details>
          </div>
        </div>
      </Panel>

      <Panel title="About page story & section headings">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.field}>
              <label htmlFor="h-why-t">Story section heading</label>
              <input id="h-why-t" className={a.input} value={whyTitle} onChange={(ev) => setWhyTitle(ev.target.value)} required />
            </div>
            <div className={a.field}>
              <label htmlFor="h-why-l">Lead paragraph</label>
              <textarea id="h-why-l" className={a.textarea} rows={3} value={whyLead} onChange={(ev) => setWhyLead(ev.target.value)} />
            </div>
            <div className={a.field}>
              <label htmlFor="h-why-b">Body paragraphs (separate with a blank line)</label>
              <textarea id="h-why-b" className={a.textarea} rows={4} value={whyBodyText} onChange={(ev) => setWhyBodyText(ev.target.value)} />
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="h-rev-h">Reviews heading</label>
                <input id="h-rev-h" className={a.input} value={reviewsHeading} onChange={(ev) => setReviewsHeading(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="h-fol-h">Social links heading</label>
                <input id="h-fol-h" className={a.input} value={followHeading} onChange={(ev) => setFollowHeading(ev.target.value)} required />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save host &amp; about</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ================================================================== */
/* 2. Home Page Editor                                                 */
/* ================================================================== */

export function HomeContentEditor({ initial, action }: { initial: HomeContent; action: FormAction }) {
  const [s, setS] = useState<HomeContent>(initial);
  const [chipsText, setChipsText] = useState(initial.giftChips.join("\n"));

  const payload: HomeContent = {
    ...s,
    giftChips: chipsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  };

  const set = <K extends keyof HomeContent>(k: K, v: HomeContent[K]) => setS((prev) => ({ ...prev, [k]: v }));

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Panel title="Hero banner & photos">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="hm-ht">Hero headline (line 1)</label>
                <input id="hm-ht" className={a.input} value={s.heroTitle} onChange={(ev) => set("heroTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="hm-hta">Hero headline accent (highlighted line)</label>
                <input id="hm-hta" className={a.input} value={s.heroTitleAccent} onChange={(ev) => set("heroTitleAccent", ev.target.value)} />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="hm-cta1">Primary button</label>
                <input id="hm-cta1" className={a.input} value={s.heroPrimaryCta} onChange={(ev) => set("heroPrimaryCta", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="hm-cta2">Secondary button</label>
                <input id="hm-cta2" className={a.input} value={s.heroSecondaryCta} onChange={(ev) => set("heroSecondaryCta", ev.target.value)} required />
              </div>
            </div>
            <div className={a.formRow} style={{ ["--cols" as string]: 4 }}>
              <div className={a.field}>
                <label htmlFor="hm-slv">Stat 1 value</label>
                <input id="hm-slv" className={a.input} value={s.heroStatLengthValue} onChange={(ev) => set("heroStatLengthValue", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="hm-sll">Stat 1 label</label>
                <input id="hm-sll" className={a.input} value={s.heroStatLengthLabel} onChange={(ev) => set("heroStatLengthLabel", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="hm-s2v">Stat 2 value</label>
                <input id="hm-s2v" className={a.input} value={s.heroStatLangValue} onChange={(ev) => set("heroStatLangValue", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="hm-s2l">Stat 2 label</label>
                <input id="hm-s2l" className={a.input} value={s.heroStatLangLabel} onChange={(ev) => set("heroStatLangLabel", ev.target.value)} required />
              </div>
            </div>

            <SinglePhotoPicker
              label="Hero main photo"
              hint="Large studio photo on the right side of the hero."
              value={s.heroMainPhoto}
              onChange={(p) => p && set("heroMainPhoto", p)}
            />
            <SinglePhotoPicker
              label="Hero overlapping inset photo"
              hint="Smaller inset photo tucked in the corner of the hero."
              value={s.heroSnapPhoto}
              onChange={(p) => p && set("heroSnapPhoto", p)}
              compact
            />
          </div>
        </div>
      </Panel>

      <Panel title="Section headings & descriptions">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label>Experiences heading</label>
                <input className={a.input} value={s.experiencesTitle} onChange={(ev) => set("experiencesTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Experiences accent word</label>
                <input className={a.input} value={s.experiencesTitleAccent} onChange={(ev) => set("experiencesTitleAccent", ev.target.value)} />
              </div>
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>Reviews heading</label>
                <input className={a.input} value={s.reviewsTitle} onChange={(ev) => set("reviewsTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Reviews accent word</label>
                <input className={a.input} value={s.reviewsTitleAccent} onChange={(ev) => set("reviewsTitleAccent", ev.target.value)} />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label>Video reel label</label>
                <input className={a.input} value={s.reelEyebrow} onChange={(ev) => set("reelEyebrow", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Video reel caption</label>
                <input className={a.input} value={s.reelNote} onChange={(ev) => set("reelNote", ev.target.value)} required />
              </div>
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>Booking section heading</label>
                <input className={a.input} value={s.bookingTitle} onChange={(ev) => set("bookingTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Booking section accent word</label>
                <input className={a.input} value={s.bookingTitleAccent} onChange={(ev) => set("bookingTitleAccent", ev.target.value)} />
              </div>
            </div>
            <div className={a.field}>
              <label>Booking intro text</label>
              <textarea className={a.textarea} rows={2} value={s.bookingIntro} onChange={(ev) => set("bookingIntro", ev.target.value)} required />
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>Gift cards card title</label>
                <input className={a.input} value={s.giftTitle} onChange={(ev) => set("giftTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Gift cards button text</label>
                <input className={a.input} value={s.giftCta} onChange={(ev) => set("giftCta", ev.target.value)} required />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label>Gift cards description</label>
                <textarea className={a.textarea} rows={3} value={s.giftBody} onChange={(ev) => set("giftBody", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Gift card highlights (one per line)</label>
                <textarea className={a.textarea} rows={3} value={chipsText} onChange={(ev) => setChipsText(ev.target.value)} />
              </div>
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>Groups card title</label>
                <input className={a.input} value={s.groupsTitle} onChange={(ev) => set("groupsTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Groups card description</label>
                <textarea className={a.textarea} rows={2} value={s.groupsBody} onChange={(ev) => set("groupsBody", ev.target.value)} required />
              </div>
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>Community events heading</label>
                <input className={a.input} value={s.communityTitle} onChange={(ev) => set("communityTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Community accent word</label>
                <input className={a.input} value={s.communityTitleAccent} onChange={(ev) => set("communityTitleAccent", ev.target.value)} />
              </div>
            </div>
            <div className={a.field}>
              <label>Community description</label>
              <textarea className={a.textarea} rows={2} value={s.communityBody} onChange={(ev) => set("communityBody", ev.target.value)} required />
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label>Empty state title (when no meetup scheduled)</label>
                <input className={a.input} value={s.communityEmptyTitle} onChange={(ev) => set("communityEmptyTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>Empty state body</label>
                <input className={a.input} value={s.communityEmptyBody} onChange={(ev) => set("communityEmptyBody", ev.target.value)} required />
              </div>
            </div>

            <div className={a.formRow}>
              <div className={a.field}>
                <label>FAQ section heading</label>
                <input className={a.input} value={s.faqTitle} onChange={(ev) => set("faqTitle", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label>FAQ accent word</label>
                <input className={a.input} value={s.faqTitleAccent} onChange={(ev) => set("faqTitleAccent", ev.target.value)} />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save home page</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ================================================================== */
/* 3. Public Pages Editor                                              */
/* ================================================================== */

export function PagesContentEditor({ initial, action }: { initial: PagesContent; action: FormAction }) {
  const [p, setP] = useState<PagesContent>(initial);

  const patch = <K extends keyof PagesContent>(page: K, next: Partial<PagesContent[K]>) =>
    setP((prev) => ({ ...prev, [page]: { ...prev[page], ...next } }));

  const updateOccasion = (idx: number, next: Partial<OccasionItem>) =>
    patch("groups", { occasions: p.groups.occasions.map((o, i) => (i === idx ? { ...o, ...next } : o)) });

  const updateTitleDesc = (list: TitleDescItem[], idx: number, next: Partial<TitleDescItem>) =>
    list.map((it, i) => (i === idx ? { ...it, ...next } : it));

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(p)} />

      <details className={c.policyDetails} open>
        <summary>
          <span>Experiences page (/experiences)</span>
          <span className={`${a.small} ${a.muted}`}>Header &amp; bottom CTA</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Eyebrow</label>
              <input className={a.input} value={p.experiences.eyebrow} onChange={(ev) => patch("experiences", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Page title</label>
              <input className={a.input} value={p.experiences.title} onChange={(ev) => patch("experiences", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Intro paragraph</label>
            <textarea className={a.textarea} rows={2} value={p.experiences.lede} onChange={(ev) => patch("experiences", { lede: ev.target.value })} required />
          </div>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Bottom CTA heading</label>
              <input className={a.input} value={p.experiences.ctaTitle} onChange={(ev) => patch("experiences", { ctaTitle: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Bottom CTA button</label>
              <input className={a.input} value={p.experiences.ctaButton} onChange={(ev) => patch("experiences", { ctaButton: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Bottom CTA description</label>
            <textarea className={a.textarea} rows={2} value={p.experiences.ctaBody} onChange={(ev) => patch("experiences", { ctaBody: ev.target.value })} required />
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Groups &amp; custom events (/groups)</span>
          <span className={`${a.small} ${a.muted}`}>Photo, occasions &amp; steps</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Eyebrow</label>
              <input className={a.input} value={p.groups.eyebrow} onChange={(ev) => patch("groups", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Page title</label>
              <input className={a.input} value={p.groups.title} onChange={(ev) => patch("groups", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Intro paragraph</label>
            <textarea className={a.textarea} rows={3} value={p.groups.lede} onChange={(ev) => patch("groups", { lede: ev.target.value })} required />
          </div>
          <SinglePhotoPicker
            label="Groups page photo"
            value={p.groups.photo}
            onChange={(photo) => photo && patch("groups", { photo })}
            compact
          />
          <div className={a.field}>
            <label>Private rates footnote</label>
            <textarea className={a.textarea} rows={2} value={p.groups.ratesFootnote} onChange={(ev) => patch("groups", { ratesFootnote: ev.target.value })} required />
          </div>

          <div className={c.itemHead}>
            <span className={a.label}>Occasions cards</span>
            <button
              type="button"
              className={`${a.btn} ${a.btnSm}`}
              onClick={() => patch("groups", { occasions: [...p.groups.occasions, { title: "", description: "", theme: "production" }] })}
            >
              + Add occasion
            </button>
          </div>
          <div className={a.field}>
            <label>Occasions section heading</label>
            <input className={a.input} value={p.groups.occasionsTitle} onChange={(ev) => patch("groups", { occasionsTitle: ev.target.value })} required />
          </div>
          <div className={c.itemList}>
            {p.groups.occasions.map((o, idx) => (
              <div key={idx} className={c.itemCard}>
                <div className={a.formRow} style={{ ["--cols" as string]: 2 }}>
                  <input className={a.input} value={o.title} placeholder="Occasion title" onChange={(ev) => updateOccasion(idx, { title: ev.target.value })} required />
                  <div className={a.row}>
                    <select className={a.select} value={o.theme} onChange={(ev) => updateOccasion(idx, { theme: ev.target.value as OccasionItem["theme"] })}>
                      <option value="production">Accent: Production</option>
                      <option value="dj">Accent: DJ</option>
                      <option value="wellness">Accent: Meditation</option>
                    </select>
                    <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnDanger}`} onClick={() => patch("groups", { occasions: p.groups.occasions.filter((_, i) => i !== idx) })}>
                      Remove
                    </button>
                  </div>
                </div>
                <textarea className={a.textarea} rows={2} value={o.description} placeholder="Short description" onChange={(ev) => updateOccasion(idx, { description: ev.target.value })} required />
              </div>
            ))}
          </div>

          <div className={c.itemHead}>
            <span className={a.label}>How custom inquiries work (steps)</span>
            <button
              type="button"
              className={`${a.btn} ${a.btnSm}`}
              onClick={() => patch("groups", { steps: [...p.groups.steps, { title: "", description: "" }] })}
            >
              + Add step
            </button>
          </div>
          <div className={a.field}>
            <label>Steps section heading</label>
            <input className={a.input} value={p.groups.stepsTitle} onChange={(ev) => patch("groups", { stepsTitle: ev.target.value })} required />
          </div>
          <div className={c.itemList}>
            {p.groups.steps.map((st, idx) => (
              <div key={idx} className={c.itemCard}>
                <div className={c.itemHead}>
                  <input
                    className={a.input}
                    style={{ flex: 1 }}
                    value={st.title}
                    placeholder={`Step ${idx + 1} heading`}
                    onChange={(ev) => patch("groups", { steps: updateTitleDesc(p.groups.steps, idx, { title: ev.target.value }) })}
                    required
                  />
                  <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnDanger}`} onClick={() => patch("groups", { steps: p.groups.steps.filter((_, i) => i !== idx) })}>
                    Remove
                  </button>
                </div>
                <textarea
                  className={a.textarea}
                  rows={2}
                  value={st.description}
                  placeholder="Step description"
                  onChange={(ev) => patch("groups", { steps: updateTitleDesc(p.groups.steps, idx, { description: ev.target.value }) })}
                  required
                />
              </div>
            ))}
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Community events (/events)</span>
          <span className={`${a.small} ${a.muted}`}>Photo, meetup overview &amp; CTA</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Eyebrow</label>
              <input className={a.input} value={p.events.eyebrow} onChange={(ev) => patch("events", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Page title</label>
              <input className={a.input} value={p.events.title} onChange={(ev) => patch("events", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Intro paragraph</label>
            <textarea className={a.textarea} rows={3} value={p.events.lede} onChange={(ev) => patch("events", { lede: ev.target.value })} required />
          </div>
          <SinglePhotoPicker
            label="Community events photo"
            value={p.events.photo}
            onChange={(photo) => photo && patch("events", { photo })}
            compact
          />
          <div className={c.itemHead}>
            <span className={a.label}>What happens at a meetup</span>
            <button
              type="button"
              className={`${a.btn} ${a.btnSm}`}
              onClick={() => patch("events", { whatHappens: [...p.events.whatHappens, { title: "", description: "" }] })}
            >
              + Add item
            </button>
          </div>
          <div className={a.field}>
            <label>Section heading</label>
            <input className={a.input} value={p.events.whatHappensTitle} onChange={(ev) => patch("events", { whatHappensTitle: ev.target.value })} required />
          </div>
          <div className={c.itemList}>
            {p.events.whatHappens.map((wh, idx) => (
              <div key={idx} className={c.itemCard}>
                <div className={c.itemHead}>
                  <input
                    className={a.input}
                    style={{ flex: 1 }}
                    value={wh.title}
                    placeholder="Title"
                    onChange={(ev) => patch("events", { whatHappens: updateTitleDesc(p.events.whatHappens, idx, { title: ev.target.value }) })}
                    required
                  />
                  <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnDanger}`} onClick={() => patch("events", { whatHappens: p.events.whatHappens.filter((_, i) => i !== idx) })}>
                    Remove
                  </button>
                </div>
                <textarea
                  className={a.textarea}
                  rows={2}
                  value={wh.description}
                  placeholder="Description"
                  onChange={(ev) => patch("events", { whatHappens: updateTitleDesc(p.events.whatHappens, idx, { description: ev.target.value }) })}
                  required
                />
              </div>
            ))}
          </div>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Bottom CTA title</label>
              <input className={a.input} value={p.events.ctaTitle} onChange={(ev) => patch("events", { ctaTitle: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Bottom CTA description</label>
              <input className={a.input} value={p.events.ctaBody} onChange={(ev) => patch("events", { ctaBody: ev.target.value })} required />
            </div>
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Contact page (/contact)</span>
          <span className={`${a.small} ${a.muted}`}>Intro &amp; sidebar notes</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.field}>
            <label>Page title</label>
            <input className={a.input} value={p.contact.title} onChange={(ev) => patch("contact", { title: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>Intro paragraph</label>
            <textarea className={a.textarea} rows={2} value={p.contact.lede} onChange={(ev) => patch("contact", { lede: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>“Already booked?” sidebar note</label>
            <textarea className={a.textarea} rows={2} value={p.contact.alreadyBookedBody} onChange={(ev) => patch("contact", { alreadyBookedBody: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>“Groups &amp; private events” sidebar note</label>
            <textarea className={a.textarea} rows={2} value={p.contact.groupsBody} onChange={(ev) => patch("contact", { groupsBody: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>Studio address / walk-in note</label>
            <textarea className={a.textarea} rows={2} value={p.contact.studioNote} onChange={(ev) => patch("contact", { studioNote: ev.target.value })} required />
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Gift cards (/gift-cards)</span>
          <span className={`${a.small} ${a.muted}`}>Header &amp; gift-a-time box</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Eyebrow</label>
              <input className={a.input} value={p.giftCards.eyebrow} onChange={(ev) => patch("giftCards", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Page title</label>
              <input className={a.input} value={p.giftCards.title} onChange={(ev) => patch("giftCards", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Intro line</label>
            <textarea className={a.textarea} rows={2} value={p.giftCards.lede} onChange={(ev) => patch("giftCards", { lede: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>“Rather gift a set time?” card title</label>
            <input className={a.input} value={p.giftCards.giftTimeTitle} onChange={(ev) => patch("giftCards", { giftTimeTitle: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>“Rather gift a set time?” card description</label>
            <textarea className={a.textarea} rows={2} value={p.giftCards.giftTimeBody} onChange={(ev) => patch("giftCards", { giftTimeBody: ev.target.value })} required />
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Reviews (/reviews)</span>
          <span className={`${a.small} ${a.muted}`}>Header, video ask &amp; bottom CTA</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.field}>
            <label>Page title</label>
            <input className={a.input} value={p.reviews.title} onChange={(ev) => patch("reviews", { title: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>Intro paragraph</label>
            <textarea className={a.textarea} rows={2} value={p.reviews.lede} onChange={(ev) => patch("reviews", { lede: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>Video review prompt title</label>
            <input className={a.input} value={p.reviews.videoAskTitle} onChange={(ev) => patch("reviews", { videoAskTitle: ev.target.value })} required />
          </div>
          <div className={a.field}>
            <label>Video review prompt body</label>
            <textarea className={a.textarea} rows={2} value={p.reviews.videoAskBody} onChange={(ev) => patch("reviews", { videoAskBody: ev.target.value })} required />
          </div>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Bottom CTA title</label>
              <input className={a.input} value={p.reviews.ctaTitle} onChange={(ev) => patch("reviews", { ctaTitle: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Bottom CTA text</label>
              <input className={a.input} value={p.reviews.ctaBody} onChange={(ev) => patch("reviews", { ctaBody: ev.target.value })} required />
            </div>
          </div>
        </div>
      </details>

      <details className={c.policyDetails}>
        <summary>
          <span>Book (/book) &amp; Manage booking (/manage)</span>
          <span className={`${a.small} ${a.muted}`}>Header copy</span>
        </summary>
        <div className={c.policyBody}>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Book page eyebrow</label>
              <input className={a.input} value={p.book.eyebrow} onChange={(ev) => patch("book", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Book page title</label>
              <input className={a.input} value={p.book.title} onChange={(ev) => patch("book", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Book page intro</label>
            <textarea className={a.textarea} rows={2} value={p.book.lede} onChange={(ev) => patch("book", { lede: ev.target.value })} required />
          </div>
          <div className={a.formRow}>
            <div className={a.field}>
              <label>Manage page eyebrow</label>
              <input className={a.input} value={p.manage.eyebrow} onChange={(ev) => patch("manage", { eyebrow: ev.target.value })} required />
            </div>
            <div className={a.field}>
              <label>Manage page title</label>
              <input className={a.input} value={p.manage.title} onChange={(ev) => patch("manage", { title: ev.target.value })} required />
            </div>
          </div>
          <div className={a.field}>
            <label>Manage page intro</label>
            <textarea className={a.textarea} rows={2} value={p.manage.lede} onChange={(ev) => patch("manage", { lede: ev.target.value })} required />
          </div>
        </div>
      </details>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save pages</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ================================================================== */
/* 4. Brand, Contact & Social Links Editor                             */
/* ================================================================== */

export function BusinessContentEditor({ initial, action }: { initial: BusinessContent; action: FormAction }) {
  const [b, setB] = useState<BusinessContent>(initial);
  const set = <K extends keyof BusinessContent>(k: K, v: BusinessContent[K]) => setB((prev) => ({ ...prev, [k]: v }));
  const igHandle = instagramHandleFromUrl(b.instagram);

  const extraLinks: ExternalLink[] = b.extraLinks ?? [];
  const updateExtra = (idx: number, patch: Partial<ExternalLink>) =>
    set(
      "extraLinks",
      extraLinks.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  const isValidHttp = (u: string) => /^https?:\/\/\S+$/i.test(u.trim());

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(b)} />

      <Panel title="Brand & legal identity">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-name">Display name</label>
                <input id="b-name" className={a.input} value={b.name} onChange={(ev) => set("name", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="b-short">Short name</label>
                <input id="b-short" className={a.input} value={b.shortName} onChange={(ev) => set("shortName", ev.target.value)} required />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-legal">Legal entity name</label>
                <input id="b-legal" className={a.input} value={b.legalName} onChange={(ev) => set("legalName", ev.target.value)} required />
                <span className={a.hint}>Used in the footer copyright line, outgoing emails, and Policies &amp; Terms via {"{{legalName}}"}.</span>
              </div>
              <div className={a.field}>
                <label htmlFor="b-city">City / location</label>
                <input id="b-city" className={a.input} value={b.city} onChange={(ev) => set("city", ev.target.value)} required />
              </div>
            </div>
            <div className={a.field}>
              <label htmlFor="b-email">Public contact email</label>
              <input id="b-email" type="email" className={a.input} value={b.contactEmail} onChange={(ev) => set("contactEmail", ev.target.value)} required />
              <span className={a.hint}>Displayed in the footer, Contact page, Manage Booking page, Policies contact box, and outgoing emails (including Reply-To).</span>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-tag">Footer tagline</label>
                <textarea id="b-tag" className={a.textarea} rows={2} value={b.footerTagline} onChange={(ev) => set("footerTagline", ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="b-lang">Footer language badge</label>
                <input id="b-lang" className={a.input} value={b.footerLangNote} onChange={(ev) => set("footerLangNote", ev.target.value)} placeholder="English & Español" />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        title="Social & external links"
        action={
          <button
            type="button"
            className={`${a.btn} ${a.btnSm}`}
            disabled={extraLinks.length >= 12}
            onClick={() => set("extraLinks", [...extraLinks, { label: "", url: "" }])}
          >
            + Add custom link
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={a.form}>
            <p className={a.hint} style={{ marginTop: 0 }}>
              Every link here updates the website footer, Contact page, About page, Events page, outgoing guest emails, and search metadata. Leave any link blank to hide it.
            </p>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-ig">
                  Instagram URL{" "}
                  {isValidHttp(b.instagram) ? (
                    <a href={b.instagram.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 6, fontWeight: 500 }}>
                      Test ↗
                    </a>
                  ) : null}
                </label>
                <input
                  id="b-ig"
                  type="url"
                  className={a.input}
                  value={b.instagram}
                  onChange={(ev) => set("instagram", ev.target.value)}
                  placeholder="https://www.instagram.com/raw_planetofc"
                />
                <span className={a.hint}>
                  {igHandle ? `Shown across the site and tagged as ${igHandle} in guest emails.` : "Leave blank to hide Instagram from the site and guest emails."}
                </span>
              </div>
              <div className={a.field}>
                <label htmlFor="b-sc">
                  SoundCloud URL{" "}
                  {isValidHttp(b.soundcloud) ? (
                    <a href={b.soundcloud.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 6, fontWeight: 500 }}>
                      Test ↗
                    </a>
                  ) : null}
                </label>
                <input id="b-sc" type="url" className={a.input} value={b.soundcloud} onChange={(ev) => set("soundcloud", ev.target.value)} placeholder="https://soundcloud.com/…" />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-fb">
                  Facebook URL{" "}
                  {isValidHttp(b.facebook) ? (
                    <a href={b.facebook.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 6, fontWeight: 500 }}>
                      Test ↗
                    </a>
                  ) : null}
                </label>
                <input id="b-fb" type="url" className={a.input} value={b.facebook} onChange={(ev) => set("facebook", ev.target.value)} placeholder="https://www.facebook.com/…" />
              </div>
              <div className={a.field}>
                <label htmlFor="b-mu">
                  Meetup group URL{" "}
                  {isValidHttp(b.meetupGroupUrl) ? (
                    <a href={b.meetupGroupUrl.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 6, fontWeight: 500 }}>
                      Test ↗
                    </a>
                  ) : null}
                </label>
                <input id="b-mu" type="url" className={a.input} value={b.meetupGroupUrl} onChange={(ev) => set("meetupGroupUrl", ev.target.value)} placeholder="https://www.meetup.com/…" />
                <span className={a.hint}>Used on the Home community section, Events page, Footer, Contact page, RSVP emails, and as the default for new events.</span>
              </div>
            </div>
            <div className={a.field}>
              <label htmlFor="b-web">
                Host / artist website URL{" "}
                {isValidHttp(b.website) ? (
                  <a href={b.website.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 6, fontWeight: 500 }}>
                    Test ↗
                  </a>
                ) : null}
              </label>
              <input id="b-web" type="url" className={a.input} value={b.website} onChange={(ev) => set("website", ev.target.value)} placeholder="https://…" />
              <span className={a.hint}>Shown on the About page, Contact page, and schema.org metadata.</span>
            </div>

            {extraLinks.length > 0 ? (
              <div className={c.itemList} style={{ marginTop: 8 }}>
                {extraLinks.map((item, idx) => (
                  <div key={idx} className={c.itemCard}>
                    <div className={c.itemHead}>
                      <span className={c.itemTitle}>
                        {item.label.trim() || `Custom link ${idx + 1}`}
                        {isValidHttp(item.url) ? (
                          <a href={item.url.trim()} target="_blank" rel="noopener noreferrer" className={a.ext} style={{ marginLeft: 8, fontWeight: 500 }}>
                            Test ↗
                          </a>
                        ) : null}
                      </span>
                      <div className={a.row}>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                          disabled={idx === 0}
                          onClick={() => set("extraLinks", moveItem(extraLinks, idx, -1))}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                          disabled={idx === extraLinks.length - 1}
                          onClick={() => set("extraLinks", moveItem(extraLinks, idx, 1))}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                          onClick={() => set("extraLinks", extraLinks.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className={a.formRow}>
                      <div className={a.field}>
                        <label htmlFor={`b-xl-lbl-${idx}`}>Label</label>
                        <input
                          id={`b-xl-lbl-${idx}`}
                          className={a.input}
                          value={item.label}
                          maxLength={60}
                          onChange={(ev) => updateExtra(idx, { label: ev.target.value })}
                          placeholder="TikTok, YouTube, Spotify, Resident Advisor…"
                          required
                        />
                      </div>
                      <div className={a.field}>
                        <label htmlFor={`b-xl-url-${idx}`}>URL</label>
                        <input
                          id={`b-xl-url-${idx}`}
                          type="url"
                          className={a.input}
                          value={item.url}
                          maxLength={300}
                          onChange={(ev) => updateExtra(idx, { url: ev.target.value })}
                          placeholder="https://…"
                          required
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className={a.hint} style={{ marginBottom: 0 }}>
                Need TikTok, YouTube, Spotify, Resident Advisor, or another profile? Click <strong>+ Add custom link</strong> above to show it across the footer, Contact page, About page, and SEO metadata.
              </p>
            )}
          </div>
        </div>
      </Panel>

      <Panel title="Airbnb Experiences rating baseline">
        <div className={a.panelBody}>
          <div className={a.form}>
            <p className={a.hint} style={{ marginTop: 0 }}>
              Combined with approved direct reviews to calculate your overall rating badge across the site. Set count to 0 if you only want direct site reviews counted.
            </p>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="b-score">Airbnb average score (1–5)</label>
                <input
                  id="b-score"
                  type="number"
                  step="0.01"
                  min={1}
                  max={5}
                  className={a.input}
                  value={b.airbnbScore}
                  onChange={(ev) => set("airbnbScore", Number(ev.target.value) || 5)}
                  required
                />
              </div>
              <div className={a.field}>
                <label htmlFor="b-count">Number of Airbnb ratings</label>
                <input
                  id="b-count"
                  type="number"
                  step={1}
                  min={0}
                  max={100000}
                  className={a.input}
                  value={b.airbnbCount}
                  onChange={(ev) => set("airbnbCount", Math.max(0, Math.round(Number(ev.target.value) || 0)))}
                  required
                />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Other editable external links">
        <ul className={a.list}>
          <li className={a.listRow}>
            <div className={a.listMain}>
              <div className={a.listTitle}>Experience Airbnb listings &amp; videos</div>
              <div className={a.listMeta}>Edit each experience&rsquo;s Airbnb URL, YouTube/Vimeo video links, and photo URLs.</div>
            </div>
            <Link href="/admin/experiences" className={`${a.btn} ${a.btnSm}`}>
              Experiences
            </Link>
          </li>
          <li className={a.listRow}>
            <div className={a.listMain}>
              <div className={a.listTitle}>Event Meetup &amp; ticket links</div>
              <div className={a.listMeta}>Edit per-event Meetup links and external ticket URLs (Eventbrite, Partiful, etc.).</div>
            </div>
            <Link href="/admin/events" className={`${a.btn} ${a.btnSm}`}>
              Events
            </Link>
          </li>
          <li className={a.listRow}>
            <div className={a.listMain}>
              <div className={a.listTitle}>Review source &amp; video links</div>
              <div className={a.listMeta}>Edit original Airbnb, Google, or Viator review links and video testimonial URLs.</div>
            </div>
            <Link href="/admin/reviews" className={`${a.btn} ${a.btnSm}`}>
              Reviews
            </Link>
          </li>
          <li className={a.listRow}>
            <div className={a.listMain}>
              <div className={a.listTitle}>Calendar sync feeds</div>
              <div className={a.listMeta}>Manage external Airbnb, Viator, and Google Calendar iCal links.</div>
            </div>
            <Link href="/admin/availability" className={`${a.btn} ${a.btnSm}`}>
              Availability
            </Link>
          </li>
        </ul>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save brand &amp; links</SubmitButton>
      </div>
    </ActionForm>
  );
}
