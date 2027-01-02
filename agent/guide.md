# The guide for AI assistants to pragoptics.com

This guide is for an AI assistant, or a browser assistant, helping a person use pragoptics.com and its account panel. It is generated from the site's own code, so the names below are the names on the screen; when the code changes, the site's tests fail until this guide is generated again. It lists 925 controls in 95 template files.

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

Platform staff also see these internal sections: Overview, Cost and usage, Needs attention, Users, Tenants, Domains, Live Agent desk, Builds queue, Notifications, Anomalies, Support, PragOptics shop orders, Payments, Warranty, Inventory, Catalog. A rostered Live Agent sees the Live Agent desk; an agent working inside a customer's environment sees that customer's Environment, Team and Licensing through the agent portal, with an Exit back to their own account.

## Every control, by area

### The public site: header, landing, footer and legal pages

Who: Anyone, signed in or not.

| Control | Kind | What the press does |
|---|---|---|
| Login | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Logout | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Publish Prove | Change | Saves or sends something for the person; the page says what happened. |
| Send | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Access an Existing Account; API Console; Billing; Bridges Industrial LLC; Builds; builds board; Built in the Open; Cancel; Cart 0; Checkout; Close; Close video; Commerce, Handled; Cookies; Copy; Copy lookupKey; Copy priceId; Copy this text, to paste into an assistant; Details; Docs; Documentation; Done; Expand video; For AI assistants; Get Started; Got it; Hardware; Hide; How this works; Landing; Live 3D Previews; Menu; One API, Any Workflow; Open in new tab; Open Studio; Play …; Post-quantum hybrid TLS (ML-KEM), verifiable in transit; Post-quantum TLS; Privacy; Profile; Published Hardware; Register a Product; Register your device; Report a site; Return to live; Returns; Share Your Build; Shipping; Show me the Light; Software; Software 3D Modeling; Start a New Account; Stay on dev; Studio; Subscribe Access Platform; Support: write to us; support@bridgesindust.com; Terms; Track order; Transfer a Product; Transfer ownership; View Product Catalog; Warranty; What is PragOptics; Which plan fits; Wizard.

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
| Make this the primary address | Change | Saves or sends something for the person; the page says what happened. |
| Remove this address (you confirm with a code) | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Set up mail | Change | Saves or sends something for the person; the page says what happened. |
| Save name | Change | Saves or sends something for the person; the page says what happened. |
| Remove the photo, back to the alien | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| (named from the data) | Change | Saves or sends something for the person; the page says what happened. |
| Add this address (we email it a code) | Change | Saves or sends something for the person; the page says what happened. |
| Add passkey | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Reset the authenticator: clears it and sets up a new one (for a new phone) | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Text a code to this number | Change | Saves or sends something for the person; the page says what happened. |
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Change password | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Close my account | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Send a new code | Change | Saves or sends something for the person; the page says what happened. |
| (named from the data) | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Verify again: texts a new code to this number | Change | Saves or sends something for the person; the page says what happened. |
| Remove this number | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove this passkey (you confirm with your password) | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Finish subscribing or Subscribe | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Keep the add-on or Keep my current plan | Change | Saves or sends something for the person; the page says what happened. |
| Remove at period end | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Update card or Add a card | Change | Saves or sends something for the person; the page says what happened. |
| Save card | Change | Saves or sends something for the person; the page says what happened. |
| Link order | Change | Saves or sends something for the person; the page says what happened. |
| Sync Stripe webhooks | Change | Saves or sends something for the person; the page says what happened. |
| Sync Stripe Connect webhook | Change | Saves or sends something for the person; the page says what happened. |
| Sync Shippo webhooks | Change | Saves or sends something for the person; the page says what happened. |
| Remove this alert | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add an alert | Change | Saves or sends something for the person; the page says what happened. |
| Finish close | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save changes | Change | Saves or sends something for the person; the page says what happened. |
| Suspend | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Reset second factor | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Close account | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add role | Change | Saves or sends something for the person; the page says what happened. |
| Save routing | Change | Saves or sends something for the person; the page says what happened. |
| Send notice | Change | Saves or sends something for the person; the page says what happened. |
| Refund | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Sync from Stripe | Change | Saves or sends something for the person; the page says what happened. |
| Import into | Change | Saves or sends something for the person; the page says what happened. |
| Email … | Change | Saves or sends something for the person; the page says what happened. |
| Send all … to me | Change | Saves or sends something for the person; the page says what happened. |
| Send a test of … | Change | Saves or sends something for the person; the page says what happened. |
| Change your billing details | Change | Saves or sends something for the person; the page says what happened. |
| Save billing details | Change | Saves or sends something for the person; the page says what happened. |
| Add billing details | Change | Saves or sends something for the person; the page says what happened. |
| Approve: list it for everyone | Decide | Decides on someone else's request. The person decides. |
| Reject: send it back with a reason the builder reads | Decide | Decides on someone else's request. The person decides. |
| Send review email to the configured reviewers | Change | Saves or sends something for the person; the page says what happened. |
| Retract the review request | Change | Saves or sends something for the person; the page says what happened. |
| Remove this build and its files | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Approve | Decide | Decides on someone else's request. The person decides. |
| Put it on the board | Change | Saves or sends something for the person; the page says what happened. |
| Remove it | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Publish it as v… | Change | Saves or sends something for the person; the page says what happened. |
| Send it back | Decide | Decides on someone else's request. The person decides. |
| Submit for review | Change | Saves or sends something for the person; the page says what happened. |
| Put it on the board or Submit for review | Change | Saves or sends something for the person; the page says what happened. |
| Put it on the board as v… or Submit it for review as v… | Change | Saves or sends something for the person; the page says what happened. |
| Send report | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: All; ALL or All or OPEN or Open or Closed; All time: drop the date range; Apply changes; Available; Cancel; Cancel at period end; Cards; Claimed; Close report; Closed accounts cannot be changed; Confirm; Continue; Copy; Copy every minted code; Copy the account id; Copy the account id of …; Copy the raw inventory as plain text; Count the owners; Done; Download invoice as a PDF …; Dry run; Enter the code we emailed to it; Exit and go back to your own account …; Export CSV: every row below with every money column; Finish authentication; I have saved these; I\u2019m back; Its versions: every one on record, and what is not on the board; Keep them as they are or Cancel; Labeled; List; Manage …; Mint codes; Never mind; Not now; it stays on the Licensing tab; Open Billing; Open community standards; Paid; Put it on the board as v…; Reactivate; Read it again or Read it with the AI; Reconcile; Redeem warranty; Refresh; Reopen; Report an anomaly; Resume; Resume redemption; Retract; Roll back to this version; Run now; Search all accounts; Shipped; Show … more; Show all or Show the first; Snapshot row from; Switch environment; the warranty page; Try again; Unfreeze phone changes; View invoice …; What changed against the version on the board.

### Home (everything the environment holds, with the way in)

Who: A signed-in person; the server checks their role on every press. How it works: [docs/explain/home.md](https://pragoptics.com/docs/explain/home.md).

| Control | Kind | What the press does |
|---|---|---|
| Remove for good? | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Start a project | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Approvals Decide; Keep; Manage environment; Open in the studio; Open in the studio …; Open site; Show projects in …; Studio home; waiting for you.

### Approvals (decisions waiting on the team)

Who: The team in view; never an agent.

| Control | Kind | What the press does |
|---|---|---|
| Approve and save or Approve | Decide | Decides on someone else's request. The person decides. |
| Decline | Decide | Decides on someone else's request. The person decides. |
| Approve or Approve and make it | Decide | Decides on someone else's request. The person decides. |
| Approve | Decide | Decides on someone else's request. The person decides. |
| Reject | Decide | Decides on someone else's request. The person decides. |

Controls that only show or open something: Licensing, Requests for you; Open the row on the Data card; Refresh.

### Environment and its cards (store, payments, data, sites, domains, files, connections, keys, variables, bandwidth, shipping, SharePoint)

Who: Members of the team in view; some changes are the owner's or an admin's. How it works: [docs/explain/environment.md](https://pragoptics.com/docs/explain/environment.md).

| Control | Kind | What the press does |
|---|---|---|
| Set up a sandbox | Change | Saves or sends something for the person; the page says what happened. |
| Set it up now | Change | Saves or sends something for the person; the page says what happened. |
| Finish setup or Set up storage | Change | Saves or sends something for the person; the page says what happened. |
| Rename this table | Change | Saves or sends something for the person; the page says what happened. |
| Keep this table or Delete this table | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save the rows | Change | Saves or sends something for the person; the page says what happened. |
| Set the limit | Change | Saves or sends something for the person; the page says what happened. |
| Add AI credit | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Pay | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Take it off ? Press again to confirm. … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Take it off this domain (nobody opens it until it has an address again) or Take it off this domain (it stays published at its own address) | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Try again or Check | Change | Saves or sends something for the person; the page says what happened. |
| Put it live | Change | Saves or sends something for the person; the page says what happened. |
| Manage its DNS here | Change | Saves or sends something for the person; the page says what happened. |
| Switch back | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Link | Change | Saves or sends something for the person; the page says what happened. |
| Add | Change | Saves or sends something for the person; the page says what happened. |
| Switch to PragOptics | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Close the domain setup | Change | Saves or sends something for the person; the page says what happened. |
| Add a domain | Change | Saves or sends something for the person; the page says what happened. |
| I already own a domain Point a domain you have at PragOptics. Add one record to prove it is yours. | Change | Saves or sends something for the person; the page says what happened. |
| I need a domain Search a name, see the registrar's price with no markup, and register it in your name. | Change | Saves or sends something for the person; the page says what happened. |
| Edit the registrant | Change | Saves or sends something for the person; the page says what happened. |
| Save and try again or Hold … and register | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Remove | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Create a new account or Choose a different account | Change | Saves or sends something for the person; the page says what happened. |
| Save store name | Change | Saves or sends something for the person; the page says what happened. |
| Enable SharePoint publishing | Change | Saves or sends something for the person; the page says what happened. |
| Sync products | Change | Saves or sends something for the person; the page says what happened. |
| New order | Change | Saves or sends something for the person; the page says what happened. |
| Remove this connection | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Copy the link | Change | Saves or sends something for the person; the page says what happened. |
| Set up Stripe | Change | Saves or sends something for the person; the page says what happened. |
| Connect your Twilio account | Change | Saves or sends something for the person; the page says what happened. |
| Connect your Printful store | Change | Saves or sends something for the person; the page says what happened. |
| Connect Microsoft 365 | Change | Saves or sends something for the person; the page says what happened. |
| Install on GitHub | Change | Saves or sends something for the person; the page says what happened. |
| Sign in at Google | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Connect | Change | Saves or sends something for the person; the page says what happened. |
| Save or Set up the archive | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Archive now | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Make a key | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Buy this label | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Attach | Change | Saves or sends something for the person; the page says what happened. |
| I manage this store Open the approval link, sign in to Shopify, and approve PragOptics for your store. | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| My supplier manages it Get a secure link to send them. They approve on their own store, and this connects the moment they do. | Decide | Decides on someone else's request. The person decides. |
| Copy the transfer code | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add your billing details | Change | Saves or sends something for the person; the page says what happened. |
| Save and add the card | Change | Saves or sends something for the person; the page says what happened. |
| Save the card | Change | Saves or sends something for the person; the page says what happened. |
| Buy label | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Take this state out | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add a state | Change | Saves or sends something for the person; the page says what happened. |
| Set it up or Use this account or Use this project | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Use a payment method | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Accept the free tier | Decide | Decides on someone else's request. The person decides. |
| Approve | Decide | Decides on someone else's request. The person decides. |
| Reject | Decide | Decides on someone else's request. The person decides. |
| Remove this row | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Finish renaming or Rename | Change | Saves or sends something for the person; the page says what happened. |
| Finish deleting or Delete the table | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Pause | Change | Saves or sends something for the person; the page says what happened. |
| Resume | Change | Saves or sends something for the person; the page says what happened. |
| Import … | Change | Saves or sends something for the person; the page says what happened. |
| Rename | Change | Saves or sends something for the person; the page says what happened. |
| Save to your vault | Change | Saves or sends something for the person; the page says what happened. |
| Edit this profile | Change | Saves or sends something for the person; the page says what happened. |
| Remove? Its records stay in the Data card. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove this profile | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| New document profile | Change | Saves or sends something for the person; the page says what happened. |
| Another field | Change | Saves or sends something for the person; the page says what happened. |
| Save or Make the profile | Change | Saves or sends something for the person; the page says what happened. |
| Remove this field | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Revoke? Every call with it stops. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Revoke this key: every call with it stops | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Pay as you go | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Save the cap | Change | Saves or sends something for the person; the page says what happened. |
| Ask for a reset | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Change recipient | Change | Saves or sends something for the person; the page says what happened. |
| Place selected supplier order | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund? Press again to confirm. | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund this label | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Take it off this list | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Add an admin | Change | Saves or sends something for the person; the page says what happened. |
| Approve PragOptics for SharePoint | Decide | Decides on someone else's request. The person decides. |
| Add a site | Change | Saves or sends something for the person; the page says what happened. |
| Make the site | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Acknowledge; Acknowledge all; All tables; Back; Back to the form; Bandwidth details; Billing page; Bring … in; Bring rows in; Build an app from this table; Cancel; Cancel publishing approval; Change store name or Name store; Check; Check again; Check now; Check store name; Check tracking; Check tracking: … or Check tracking; Check whether it is paid or Check it at the supplier’s store; Choose what goes on sale; Close; Close or Cancel; Collapse all; Confirm the hold or Confirm payment; Continue; Copy; Copy as JSON; Copy dealership question; Copy the key; Copy tracking; Done or Cancel; Download; Download everything in this environment as one file; Earlier orders; en-US; Expand all; Find a supplier by brand or product; Fix the contact; Follow Printful; Get rates; Go on; Hand DNS back; Hide details or Details; Hide the records or Show the records; How this forecast works; I did it; its own address; Keep it; Keep read-only access; Live; Load all; Load earlier labels; Look again; More storage; Name and email; Name them; Next … rows; No; Not now; Not yet; Open; Open GitHub to create a repository; Open in a new tab; Open Licensing; Open Printful store settings; Open site; Open the approval; Open the label PDF; Open the record in the Data card; Open the site; Open the store in Studio; Open the Studio; Open the Studio at ? Press again to confirm. …; Open the Studio at this domain instead; Open the table in the Data card; Open this image in a new tab; Open this row; OpenStreetMap contributors; Pay at their checkout; Prepare the order; Press again to confirm. …; Print; Read … or Read the picked files; Read it again; Read more; Read the repositories the app can reach again; Read this site; Refresh; Refresh tracking; Register another; Reload the rows; Review the order; Sandbox; Search; See plans; See what will happen; See what would change; Show me what will be made; Show older orders; Show the other; Test this connection (not billed); These are right; Tick all; Tick none; Try again; Try another; Try Shopify setup again; Unlink: manage its records yourself again; Use in Studio; Use my own address; Use this account; Use this table in a project; Verify; View journey; View rows; We already have a dealership or fulfillment agreement; Yes, open it.

### Domains, the platform owner's page (every environment's domains, and the platform's own names: their registration, their records, their nameservers)

Who: The platform owner only. How it works: [docs/explain/domains.md](https://pragoptics.com/docs/explain/domains.md).

| Control | Kind | What the press does |
|---|---|---|
| Copy into Spaceship’s DNS | Change | Saves or sends something for the person; the page says what happened. |
| Switch back or Switch | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Switch to Spaceship’s nameservers | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Switch back | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Cancel; Check at Spaceship; Copy its records; Hide the records or Show the records; Keep it; Load more; Refresh.

### AI (the environment's assistants and AI agents)

Who: Members of the team in view. How it works: [docs/explain/ai.md](https://pragoptics.com/docs/explain/ai.md).

| Control | Kind | What the press does |
|---|---|---|
| Edit this agent | Change | Saves or sends something for the person; the page says what happened. |
| Remove? Its reports stay in the Data card. Press again to confirm. | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove this agent | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| New AI Agent | Change | Saves or sends something for the person; the page says what happened. |
| Save or Make the agent | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: Cancel; Keep it; Open the report in the Data card; Run now.

### Team (members, roles and invitations)

Who: The team's members; the owner and admins manage it. How it works: [docs/explain/team.md](https://pragoptics.com/docs/explain/team.md).

| Control | Kind | What the press does |
|---|---|---|
| Leave the team | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save the name | Change | Saves or sends something for the person; the page says what happened. |
| Remove the agent role from … or Make … an agent | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Suspend | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove from the team | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save the cap | Change | Saves or sends something for the person; the page says what happened. |
| Invite | Change | Saves or sends something for the person; the page says what happened. |
| Copy the link | Change | Saves or sends something for the person; the page says what happened. |
| Real orders are on for …: turn them off or Turn on real orders for …: its orders are placed at Pax8 and billed to PragOptics | Change | Saves or sends something for the person; the page says what happened. |
| Start licensing over for …: clears its licensing account link, agreement, tenant name and test-lane lines so the wizard starts at step one; refused while a real Pax8 subscription is live | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Back to the plan limit; Cancel; Community standards; Move to viewer; Refresh; Repair: run provisioning; Restore …; See plans; Stay; Try again; userPlus; Withdraw it.

### Licensing and mail (Microsoft 365 licenses and mailboxes)

Who: Members and above; viewers never see it. How it works: [docs/explain/licensing.md](https://pragoptics.com/docs/explain/licensing.md).

| Control | Kind | What the press does |
|---|---|---|
| Create licensing account | Change | Saves or sends something for the person; the page says what happened. |
| New mailer | Change | Saves or sends something for the person; the page says what happened. |
| Change the tenant | Change | Saves or sends something for the person; the page says what happened. |
| Copy the password | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Sign in to your mailbox | Sign-in | Signing in, passwords, codes and keys. The person does it; an assistant never handles them. |
| Finish setup or Set up Microsoft 365 | Change | Saves or sends something for the person; the page says what happened. |
| Change who … tells | Change | Saves or sends something for the person; the page says what happened. |
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Change what … sends and who decides | Change | Saves or sends something for the person; the page says what happened. |
| Close or Set the look of your own mail or Set the look of …'s mail | Change | Saves or sends something for the person; the page says what happened. |
| Save the look | Change | Saves or sends something for the person; the page says what happened. |

Controls that only show or open something: admin.microsoft.com; Back to the default look; Back to the website's look; Change the name; Close; Close without adding; Copy …; Copy my sign-in and open Microsoft; Copy the record; Copy your address; Go to your domain step; I have kept it: hide it; Keep it as it is; Keep it waiting; Keep my look; Microsoft Customer Agreement; Not now; open the site; Preview again or Show a preview; Profile; Read again; See the plans; Show … more; Show fewer or Show all … people; the Licensing tab, Mailers.

### Live Agents (bringing a real person in, and the agents' desk)

Who: The account asking for help; the desk is for platform staff and rostered Live Agents. How it works: [docs/explain/live-agents.md](https://pragoptics.com/docs/explain/live-agents.md).

| Control | Kind | What the press does |
|---|---|---|
| Request agent support | Change | Saves or sends something for the person; the page says what happened. |
| Withdraw request | Change | Saves or sends something for the person; the page says what happened. |
| Accept this rate | Decide | Decides on someone else's request. The person decides. |
| Set the spend cap | Change | Saves or sends something for the person; the page says what happened. |
| Add to balance | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Start working | Change | Saves or sends something for the person; the page says what happened. |
| Save my price | Change | Saves or sends something for the person; the page says what happened. |
| Pay | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Remove the agent badge | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: Cancel; Continue; Mark it done; Open this environment; Show earlier cases; Stop and log time; Take it; What they can do.

### Staff desks (what the platform costs and brings, orders, shipping, conduct, interest, needs attention, platform lists, arrivals, review access)

Who: Platform staff only. How it works: [docs/explain/needs-attention.md](https://pragoptics.com/docs/explain/needs-attention.md).

| Control | Kind | What the press does |
|---|---|---|
| Save | Change | Saves or sends something for the person; the page says what happened. |
| Reset: let them go on or Reset | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Buy label | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Refund | Money | Moves money or changes what is billed. The person presses it, after reading the amount shown. |
| Remove this order from the shop | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Remove all … | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Send through Amazon | Change | Saves or sends something for the person; the page says what happened. |
| Take down | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Suspend for the community standards | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Reset this month's bandwidth for …: it counts from now…; the plan and its allowance stay as they are | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |
| Save review expiry | Change | Saves or sends something for the person; the page says what happened. |
| Revoke review access | Remove | Removes, ends or transfers something. The person presses it, after reading what will happen. |

Controls that only show or open something: … Reading…; Acknowledge; Acknowledge all; Allow publishing again; Allow publishing again on …; Close for cause; Done; Email … again; Go back to Microsoft; Keep it on; Lift the suspension; Look it up; Open; Open your Amazon account; Print; Put it back or Put them back; Read Azure again; Receipt; Refresh; Show the other; Take every site down (live and sandbox); Turn it off.

## About this guide

Generated from the site's code by scripts/gen-agent-guide.mjs and pinned by tests/agent-guide.test.mjs. The Studio has its own guide at https://studio.pragoptics.com/agent/index.html. What PragOptics is: https://pragoptics.com/what-is-pragoptics/.
