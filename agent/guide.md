# The guide for AI assistants to pragoptics.com

This guide is for an AI assistant, or a browser assistant, helping a person use pragoptics.com and its account panel. It is generated from the site's own code, so the names below are the names on the screen; when the code changes, the site's tests fail until this guide is generated again. It lists 508 controls in 74 template files.

## What an assistant never does on its own

Four kinds of press belong to the person. An assistant reads out what the press will do, and the person presses it:

- **Money:** anything that pays, subscribes, buys, refunds, renews or changes what is billed.
- **Remove:** anything that deletes, removes, ends, revokes, suspends, closes or transfers.
- **Sign-in:** signing in or out, passwords, passkeys, two-step codes, recovery codes and keys. An assistant never types a password, a code, a card number or a key.
- **Decide:** approving, rejecting or accepting someone else's request, an invitation, or terms.

An assistant may read pages, open sections and cards, fill in a form for the person to check, and explain what a control does. Publishing a site, sending mail and inviting someone reach other people: an assistant presses those only when the person asked for that exact thing. The server checks the person's role on every press, whatever the page shows.

## The kinds of press

| Kind | What the press does | Who presses it |
|---|---|---|
| Look | Shows or opens something; changes nothing. | The assistant may |
| Change | Saves or sends something for the person; the page says what happened. | The assistant, only when the person asked for that change |
| Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. | The person |
| Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. | The person |
| Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. | The person |
| Decide | Decides on someone else's request. The person decides. | The person |

## Where things are

The account panel opens from the account button in the site's header once the person is signed in. Its sections, as the code lists them:

| Section | Who sees it |
|---|---|
| Home | The signed-in person |
| Approvals | The team in view, never an agent |
| Profile | The signed-in person |
| Registered hardware | The signed-in person |
| Billing | The signed-in person |
| Team | The team's members |
| Environment | Members of the team in view |
| AI | Members of the team in view |
| Licensing | Members and above; viewers never see it |
| Live Agents | The account asking for help |
| Shop purchases | The signed-in person |
| My Builds | The signed-in person |

Platform staff also see these internal sections: Overview, Needs attention, Users, Tenants, Live Agent desk, Builds queue, Notifications, Anomalies, Support, PragOptics shop orders, Payments, Warranty, Inventory, Catalog, AI desk. A rostered Live Agent sees the Live Agent desk; an agent working inside a customer's environment sees that customer's Environment, Team and Licensing through the agent portal, with an Exit back to their own account.

## Every control, by area

### The public site: header, landing, footer and legal pages

Who: Anyone, signed in or not.

| Control | Kind | What the press does |
|---|---|---|
| Login | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Logout | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Publish Prove | Change | Saves or sends something for the person; the page says what happened. |
| Send | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Access an Existing Account; API Console; Billing; Bridges Industrial LLC; Builds; builds board; Built in the Open; Cancel; Cart 0; Checkout; Close; Close video; Commerce, Handled; Cookies; Copy; Copy lookupKey; Copy priceId; Copy this text, to paste into an assistant; Details; Docs; Documentation; Done; Expand video; For AI assistants; Get Started; Got it; Hardware; Hide; How this works; Landing; Live 3D Previews; Menu; One API, Any Workflow; Open in new tab; Open Studio; Play …; Post-quantum hybrid TLS (ML-KEM), verifiable in transit; Post-quantum TLS; Privacy; Profile; Published Hardware; Register a Product; Register your device; Report a site; Return to live; Returns; Share Your Build; Shipping; Show me the Light; Software; Software 3D Modeling; Start a New Account; Stay on dev; Studio; Subscribe Access Platform; Support: write to us; support@bridgesindust.com; Terms; Track order; Transfer a Product; Transfer ownership; View Product Catalog; Warranty; What is PragOptics; What PragOptics runs for a business; Which plan fits; Wizard.

### Sign-up, plans and payment method (the wizard)

Who: Anyone, signed in or not. How it works: [docs/explain/plans.md](https://pragoptics.com/docs/explain/plans.md).

| Control | Kind | What the press does |
|---|---|---|
| Create Billing Profile | Change | Saves or sends something for the person; the page says what happened. |
| Save Payment Method & Activate | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Start free | Change | Saves or sends something for the person; the page says what happened. |
| Start with | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Annual; Back; Continue; Included; Monthly; Not offered; One seat fewer; One seat more; Refresh Status; Selected or Choose; Stay on Free; Your plan.

### Sign-in and two-step verification

Who: The person signing in. How it works: [docs/explain/security.md](https://pragoptics.com/docs/explain/security.md).

| Control | Kind | What the press does |
|---|---|---|
| Passkey: fingerprint, face, or PIN on this device | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Resend the code | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Create passkey | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Resend | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Use passkey | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Use your authenticator code instead or Use a recovery code instead | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Use your authenticator instead or Use a recovery code | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Use your passkey instead | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |

Controls that only show or open something: Authenticator app: a 6-digit code; Back; Cancel; Close; Continue; Copy; Download; Finish; Verify; Verify continue; Write to us.

### The API Console

Who: Anyone, signed in or not.

| Control | Kind | What the press does |
|---|---|---|
| Send Request | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Copy curl; Copy Raw Response; Format JSON; Minify; Repair JSON.

### The hardware and software shop, cart and checkout

Who: Anyone, signed in or not. How it works: [docs/explain/orders.md](https://pragoptics.com/docs/explain/orders.md).

| Control | Kind | What the press does |
|---|---|---|
| Add to cart | Change | Saves or sends something for the person; the page says what happened. |
| Preorder: | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Notify me | Change | Saves or sends something for the person; the page says what happened. |
| ♥ Donate | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Preorder: deposit | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Notify me at launch | Change | Saves or sends something for the person; the page says what happened. |
| Add open cart | Change | Saves or sends something for the person; the page says what happened. |
| Sign in | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Remove donation | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Pay | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Create an account to link this order | Change | Saves or sends something for the person; the page says what happened. |
| Checkout coming soon | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |

Controls that only show or open something: Back; Back to home; Back to shop; Back to warranty; Back to warranty or Back to shop; Coming soon; Continue to payment; Decrease quantity; Download …; Find my order; Get shipping rates or Continue to payment; Go to checkout →; Increase quantity; Keep shopping; Open; Open details for …; Open Shop purchases; Open Studio; Open the Hardware Shop; privacy policy; returns policy; Shipping policy; Track order; View …; View details; View shipment journey; write to us.

### Warranty registration, redemption and transfer

Who: Anyone; registering needs no account. How it works: [docs/explain/warranty.md](https://pragoptics.com/docs/explain/warranty.md).

| Control | Kind | What the press does |
|---|---|---|
| Register to my account Added to Registered hardware, ready to redeem when you need it. | Change | Saves or sends something for the person; the page says what happened. |
| sign out | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Register my product Just the warranty. No account, no sign-in. | Change | Saves or sends something for the person; the page says what happened. |
| Register create an account Adds the platform: cloud sync, API access, optional subscription. | Change | Saves or sends something for the person; the page says what happened. |
| Sign in | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Create account | Change | Saves or sends something for the person; the page says what happened. |
| Register another device | Change | Saves or sends something for the person; the page says what happened. |
| Email me a claim code | Change | Saves or sends something for the person; the page says what happened. |
| Request another code | Change | Saves or sends something for the person; the page says what happened. |
| Send them a confirmation code | Change | Saves or sends something for the person; the page says what happened. |
| Complete transfer | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Add that email to your account; Back; Back to PragOptics; Check my redemption; Continue; Different email?; Done; Get them started →; How registration and transfers work; Redeem; Register; See plans; Transfer; Try a different email; Verify code; View Registered hardware.

### The Builds board (modules others publish)

Who: Anyone, signed in or not; publishing needs an account allowed to publish. How it works: [docs/explain/my-builds.md](https://pragoptics.com/docs/explain/my-builds.md).

| Control | Kind | What the press does |
|---|---|---|
| Sign in | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |

Controls that only show or open something: Close; Copy; Download; No wrap; Open in the Studio; Open in the Studio ….

### Joining a team from an invitation

Who: The person the invitation names. How it works: [docs/explain/team.md](https://pragoptics.com/docs/explain/team.md).

| Control | Kind | What the press does |
|---|---|---|
| Accept invite | Decide | Decides on someone else's request. The person decides. |
| Not you? Sign out | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Sign in | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Create account | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Back to PragOptics; Open Team.

### Quark, the assistant inside the account panel

Who: A signed-in person; the server checks their role on every press.

| Control | Kind | What the press does |
|---|---|---|
| Send | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Close ….

### The account panel: Profile, Billing, Shop purchases, Registered hardware, and the staff desks drawn in the same file

Who: A signed-in person; the server checks their role on every press; the staff desks are platform staff only. How it works: [docs/explain/billing.md](https://pragoptics.com/docs/explain/billing.md).

| Control | Kind | What the press does |
|---|---|---|
| Ask support | Change | Saves or sends something for the person; the page says what happened. |
| Sign out | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| (named from the data) | Change | Saves or sends something for the person; the page says what happened. |
| Send a new code | Change | Saves or sends something for the person; the page says what happened. |
| (named from the data) | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Change password | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Link order | Change | Saves or sends something for the person; the page says what happened. |
| Sync Stripe webhooks | Change | Saves or sends something for the person; the page says what happened. |
| Sync Stripe Connect webhook | Change | Saves or sends something for the person; the page says what happened. |
| Sync Shippo webhooks | Change | Saves or sends something for the person; the page says what happened. |
| Remove this alert | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add an alert | Change | Saves or sends something for the person; the page says what happened. |
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Finish close | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save changes | Change | Saves or sends something for the person; the page says what happened. |
| Suspend | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Reset second factor | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Close account | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Send a labelled internal routing test | Change | Saves or sends something for the person; the page says what happened. |
| Send a labelled internal owner-routing test | Change | Saves or sends something for the person; the page says what happened. |
| Send a test through the saved routing | Change | Saves or sends something for the person; the page says what happened. |
| Remove … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add role | Change | Saves or sends something for the person; the page says what happened. |
| Save routing | Change | Saves or sends something for the person; the page says what happened. |
| Send notice | Change | Saves or sends something for the person; the page says what happened. |
| Refund | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Sync from Stripe | Change | Saves or sends something for the person; the page says what happened. |
| Import into | Change | Saves or sends something for the person; the page says what happened. |
| Send report | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: All; ALL or All or OPEN or Open or Closed; All time: drop the date range; Available; Cancel; Cards; Claimed; Close report; Closed accounts cannot be changed; Confirm; Continue; Copy every minted code; Copy the raw inventory as plain text; Done; Download invoice as a PDF …; Dry run; Exit and go back to your own account …; Export CSV: every row below with every money column; Finish authentication; I have saved these; I\u2019m back; Labeled; List; Manage …; Mint codes; Open community standards; Paid; Reactivate; Read it again or Read it with the AI; Reconcile; Reopen; Report an anomaly; Run now; Search all accounts; Shipped; Snapshot row from; Switch environment; the warranty page; Unfreeze phone changes; View invoice ….

### Home (everything the environment holds, with the way in)

Who: A signed-in person; the server checks their role on every press. How it works: [docs/explain/home.md](https://pragoptics.com/docs/explain/home.md).

| Control | Kind | What the press does |
|---|---|---|
| Remove for good? | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Approvals Decide; Keep; Manage environment; Open in the studio …; Open site; Show projects in …; waiting for you.

### Approvals (decisions waiting on the team)

Who: The team in view; never an agent.

Controls that only show or open something: Licensing, Requests for you.

### Environment and its cards (data, sites, domains, files, connections, keys, variables, bandwidth, shipping)

Who: Members of the team in view; some changes are the owner's or an admin's. How it works: [docs/explain/environment.md](https://pragoptics.com/docs/explain/environment.md).

| Control | Kind | What the press does |
|---|---|---|
| Pay | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Take it off ? Press again to confirm. … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| I already own a domain Point a domain you have at PragOptics. Add one record to prove it is yours. | Change | Saves or sends something for the person; the page says what happened. |
| I need a domain Search a name, see the registrar's price with no markup, and register it in your name. | Change | Saves or sends something for the person; the page says what happened. |
| Create a new account or Choose a different account | Change | Saves or sends something for the person; the page says what happened. |
| Save store name | Change | Saves or sends something for the person; the page says what happened. |
| Remove? The credential is deleted and anything using it stops. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Revoke? Every call with it stops. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| I manage this store Open the approval link, sign in to Shopify, and approve PragOptics for your store. | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| My supplier manages it Get a secure link to send them. They approve on their own store, and this connects the moment they do. | Decide | Decides on someone else's request. The person decides. |
| Save the card | Change | Saves or sends something for the person; the page says what happened. |
| Add a card for renewals | Change | Saves or sends something for the person; the page says what happened. |
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Rename | Change | Saves or sends something for the person; the page says what happened. |
| Remove | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove? Its records stay in the Data card. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Pay as you go | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Change recipient | Change | Saves or sends something for the person; the page says what happened. |
| Place selected supplier order | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund? Press again to confirm. | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |

Controls that only show or open something: Acknowledge; Acknowledge all; All tables; Back; Bandwidth details; Cancel; Change store name or Name store; Check store name; Close; Collapse all; Continue; Copy; Copy tracking; en-US; Expand all; How this forecast works; its own address; Live; Load earlier labels; More storage; Not now or Close; Open; Open …; Open billing details; Open Printful store settings; Open site; Open the Studio at ? Press again to confirm. …; Open this image in a new tab; OpenStreetMap contributors; Press again to confirm. …; Print; Refresh tracking; Review selected order; Sandbox; See plans; Show the other; Use this account; Use this project; View journey; We already have a dealership or fulfillment agreement.

### AI (the environment's assistants and AI agents)

Who: Members of the team in view. How it works: [docs/explain/ai.md](https://pragoptics.com/docs/explain/ai.md).

| Control | Kind | What the press does |
|---|---|---|
| Remove? Its reports stay in the Data card. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

### Team (members, roles and invitations)

Who: The team's members; the owner and admins manage it. How it works: [docs/explain/team.md](https://pragoptics.com/docs/explain/team.md).

Controls that only show or open something: Refresh; See plans; userPlus.

### Licensing and mail (Microsoft 365 licenses and mailboxes)

Who: Members and above; viewers never see it. How it works: [docs/explain/licensing.md](https://pragoptics.com/docs/explain/licensing.md).

| Control | Kind | What the press does |
|---|---|---|
| ).join('') fromPrice(p.id) | Change | Saves or sends something for the person; the page says what happened. |
| Turn off | Change | Saves or sends something for the person; the page says what happened. |
| Turn on | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: admin.microsoft.com; Approve the Exchange runtime; Approve the Graph app; Check; Go to your domain step; Microsoft Customer Agreement; open the site; Profile; See the plans; the Licensing tab, Mailers.

### Free owners' notice tenants (the Notifications desk)

Who: The platform owner only. How it works: [docs/explain/licensing.md](https://pragoptics.com/docs/explain/licensing.md).

| Control | Kind | What the press does |
|---|---|---|
| Add | Change | Saves or sends something for the person; the page says what happened. |

### Live Agents (bringing a real person in, and the agents' desk)

Who: The account asking for help; the desk is for platform staff and rostered Live Agents. How it works: [docs/explain/live-agents.md](https://pragoptics.com/docs/explain/live-agents.md).

| Control | Kind | What the press does |
|---|---|---|
| Pay | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |

Controls that only show or open something: Cancel; Continue; Show earlier cases.

### Staff desks (orders, shipping, conduct, interest, needs attention, platform lists, arrivals, review access)

Who: Platform staff only. How it works: [docs/explain/needs-attention.md](https://pragoptics.com/docs/explain/needs-attention.md).

| Control | Kind | What the press does |
|---|---|---|
| Buy label | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Save review expiry | Change | Saves or sends something for the person; the page says what happened. |
| Revoke review access | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Acknowledge; Acknowledge all; Done; Open; Print; Receipt; Show the other.

## About this guide

Generated from the site's code by scripts/gen-agent-guide.mjs and pinned by tests/agent-guide.test.mjs. The Studio has its own guide at https://studio.pragoptics.com/agent/index.html. What PragOptics is: https://pragoptics.com/what-is-pragoptics/.
