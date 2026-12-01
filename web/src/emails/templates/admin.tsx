/** Admin account emails (English only, sent to the owner): password reset / first-time setup. */
import { Layout } from "../components/Layout";
import { A, Actions, Btn, Eyebrow, H1, P } from "../components/ui";
import type { EmailOutput } from "../types";

export type AdminPasswordResetView = {
  /** One-time link to /admin/login/reset. */
  resetUrl: string;
  minutes: number;
  /** True when this email has never had its own password (first-time setup wording). */
  firstTime: boolean;
};

export function adminPasswordResetEmail(v: AdminPasswordResetView): EmailOutput {
  const subject = v.firstTime ? "Set your Raw Planet admin password" : "Reset your Raw Planet admin password";
  const element = (
    <Layout lang="en" audience="host" preview={`This link works once, for the next ${v.minutes} minutes.`}>
      <Eyebrow>Studio admin</Eyebrow>
      <H1>{v.firstTime ? "Set your admin password" : "Reset your admin password"}</H1>
      <P>
        {v.firstTime
          ? "Someone (hopefully you) asked to set a password for the Raw Planet admin. Choose one with the button below."
          : "Someone (hopefully you) asked to reset the password for the Raw Planet admin. Choose a new one with the button below."}
      </P>
      <Actions>
        <Btn href={v.resetUrl}>{v.firstTime ? "Set my password" : "Choose a new password"}</Btn>
      </Actions>
      <P small muted>
        The link works once and expires in {v.minutes} minutes. Button not working? Copy this into your browser: <A href={v.resetUrl}>{v.resetUrl}</A>
      </P>
      <P small muted>
        Didn&apos;t ask for this? Ignore this email. Your password stays as it is, and nobody can get in without this link.
      </P>
    </Layout>
  );
  return { subject, element };
}
