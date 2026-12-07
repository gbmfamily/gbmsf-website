# GBMSF email setup (gbmsf.org)

The goal is fellowship addresses that **send and receive** properly, don't land in spam, and can't easily be faked by someone else.

| Address | Who reads it |
|---|---|
| `hello@gbmsf.org` | National Secretariat (general enquiries) |
| `lautech@gbmsf.org`, `uniilesha@gbmsf.org`, `uniosun@gbmsf.org` | Each campus fellowship |
| `futa@gbmsf.org`, `oau@gbmsf.org` (later) | Cell fellowships |
| `president@`, `secretary@` … (optional) | Whoever holds the office; points to a mailbox, changed at handover |

**What we use, all free:**
- **Cloudflare (Free plan)** runs the domain's DNS, the address book that tells the internet where the website and the email live.
- **Zoho Mail Forever Free** gives up to 5 real mailboxes (5 GB each) on gbmsf.org, used through mail.zoho.com and the Zoho Mail phone app.

**Why not Cloudflare Email Routing + Gmail "Send mail as"?** Receiving through it works, but Google is ending Gmail's "Send mail as" for addresses Google doesn't host in **January 2027**. It may already block new setups. Cloudflare's own sending is limited to your own verified addresses on the free plan. So that route can't reliably *send* as @gbmsf.org.

Free plans change. Before starting, check that Zoho's sign-up page still offers **Forever Free** for your region.

---

## Before you start (one fellowship-owned login)

Nothing should depend on one student's personal account.

1. Create one fellowship Google account just for administration (for example `gbmsf.office@gmail.com`). Turn on 2-Step Verification and save the backup codes.
2. Use this account to sign up for **Cloudflare**, and as the recovery email for the Zoho admin.
3. Keep the passwords and backup codes in one place the National Secretariat controls, such as a password manager or a sealed record. Hand them over with the office every session.

## Step 1: Move gbmsf.org's DNS to Cloudflare

This doesn't move the domain itself. It stays registered where you bought it.

1. Sign in to Cloudflare → **Add a domain** → `gbmsf.org` → choose the **Free** plan.
2. Cloudflare copies your existing records. Check the DNS list matches the table below, and add anything missing:

   | Type | Name | Content | Proxy status |
   |---|---|---|---|
   | A | `@` | `185.199.108.153` | **DNS only** (grey cloud) |
   | A | `@` | `185.199.109.153` | DNS only |
   | A | `@` | `185.199.110.153` | DNS only |
   | A | `@` | `185.199.111.153` | DNS only |
   | CNAME | `www` | `gbmfamily.github.io` | DNS only |

   Keep GitHub records **DNS only** so GitHub can keep renewing the site's HTTPS certificate. Delete any old MX or email records the registrar had added.
3. Cloudflare shows two nameservers (like `xxx.ns.cloudflare.com`). At your registrar, open gbmsf.org → **Nameservers** → **Custom**, and replace the existing ones with Cloudflare's two.
4. Wait for Cloudflare to email you that the domain is **Active**. This usually takes minutes, but can take up to 24 hours.
5. Check that **https://gbmsf.org** still opens. In the GitHub repository, **Settings → Pages** should still show the custom domain with a green DNS check.

## Step 2: Create the Zoho mailboxes

1. Go to Zoho Mail's pricing page and choose **Forever Free** → sign up.
2. Choose **Sign up with a domain I already own** → `gbmsf.org`. The first mailbox you create becomes the **super admin**. Make it `hello@gbmsf.org`, and use the fellowship Gmail as its recovery address.
3. **Verify the domain:** Zoho shows a TXT record (`zoho-verification=…`). In Cloudflare → **DNS → Records → Add record**: Type `TXT`, Name `@`, Content as Zoho shows. Back in Zoho, press **Verify**.
4. **Add users:** create `lautech@`, `uniilesha@` and `uniosun@`. That is 4 of the 5 free mailboxes, with one spare for a cell later. Give each chapter its own password, and set a recovery phone or email that belongs to the chapter, not to one student.
5. **Role or extra addresses** (`president@`, `secretary@`, a second cell): in the Zoho admin console, add them as **email aliases** of an existing mailbox, or as a **group** that delivers to several people. If the free plan won't allow it, use the spare mailbox or skip them for now.

## Step 3: Email DNS records in Cloudflare

Zoho's admin console (**Domains → gbmsf.org → Email configuration**) lists the exact values for your account. **Always copy Zoho's values**. Zoho uses different servers by region (`zoho.com`, `zoho.eu`, …), so the examples below may differ. Set every email record to **DNS only**.

| Purpose | Type | Name | Content (example: use Zoho's) | Priority |
|---|---|---|---|---|
| Receive mail | MX | `@` | `mx.zoho.com` | 10 |
| Receive mail | MX | `@` | `mx2.zoho.com` | 20 |
| Receive mail | MX | `@` | `mx3.zoho.com` | 50 |
| SPF: who may send for gbmsf.org | TXT | `@` | `v=spf1 include:zohomail.com ~all` | |
| DKIM: digital signature | TXT | `<selector>._domainkey` (from Zoho) | the long `v=DKIM1; k=rsa; p=…` value from Zoho | |
| DMARC: what to do with fakes | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:hello@gbmsf.org` | |

- **SPF:** there must be only **one** `v=spf1` record. If you later add another sending service, add its `include:` inside the same record.
- **DKIM:** in Zoho admin → **Domains → gbmsf.org → DKIM** → **Add** → it shows a selector and value. Add it in Cloudflare, then in Zoho press **Verify** and make sure DKIM is **enabled**.
- **DMARC** starts at `p=none`, which watches but doesn't block. Tighten it in Step 5.
- Optional: Cloudflare → **Email → DMARC Management** turns the DMARC reports into a readable dashboard.

In Zoho, press **Verify** on the MX, SPF and DKIM checks until they are all green.

## Step 4: Test (tick each box)

- [ ] From `hello@gbmsf.org` (mail.zoho.com), send a message to a personal Gmail address. It arrives in the **Inbox**, not Spam.
- [ ] In Gmail, open it → ⋮ → **Show original**. It shows **SPF: PASS**, **DKIM: PASS** and **DMARC: PASS**, with no "via …" next to the sender.
- [ ] Reply from Gmail. The reply arrives in `hello@`.
- [ ] Repeat with each chapter mailbox.
- [ ] Send from `hello@` to the test address at **mail-tester.com** and aim for **9/10 or better**. It tells you exactly what to fix.
- [ ] Install the **Zoho Mail** app on the phones that need it, and sign in with each mailbox.
- [ ] Put each address in the console (**Site & beliefs** and **Chapters → Contact**), publish, then download fresh **Letterheads**.

## Step 5: Tighten spoof protection (after 2–4 weeks)

When DMARC reports (or Cloudflare's DMARC dashboard) show only Zoho sending as gbmsf.org, and everything passes:

1. Change `_dmarc` to `v=DMARC1; p=quarantine; pct=100; rua=mailto:hello@gbmsf.org`. Fakes now go to spam.
2. After another 2–4 weeks with no problems, change `p=quarantine` to `p=reject`. Fakes are now refused outright.
3. Optionally change SPF's `~all` to `-all`.

If you later add a newsletter tool or a website form that sends as @gbmsf.org, set up its SPF and DKIM for gbmsf.org **before** it sends, or DMARC will block its mail.

## Handover every session

- The outgoing secretary changes each mailbox password **together with** the incoming one, and updates the recovery phone or email.
- Change role aliases (`president@` …) to point to the new office holder's mailbox.
- Keep the Zoho super-admin (`hello@`) and Cloudflare logins with the National Secretariat, not with a chapter.

## If you ever need more

- Over 5 mailboxes, or desktop apps like Outlook: a paid Zoho plan, which keeps everything above unchanged (check current prices).
- Receive-only extra addresses: Cloudflare Email Routing can forward an address to a Gmail inbox. It can't share the main domain with Zoho's MX records, so use it only on a subdomain or if you drop Zoho.

*Checked 7 December 2026 against: Google's Gmail notice on third-party "Send as" (support.google.com/mail/answer/17101213), Cloudflare Email Routing docs, and Zoho Mail pricing.*
