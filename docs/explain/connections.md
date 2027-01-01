# Connected accounts

Your environment acts through accounts you already hold: Twilio for text messages, Shippo for shipping labels, Stripe for taking payments, GitHub for your code, a Shopify store or supplier for the goods you sell, Microsoft 365 for the SharePoint lists and workbooks the software imports, Google for assistants that answer on your own Gemini account. Connecting one means handing the platform that account's credential, or your approval at the provider, exactly once. From then on the platform uses it on your behalf, and you never see or type it again.

## How a connection is made

```flow
Pick the account | Choose the provider and give the connection a name you will recognise, like "Shop SMS" or "Live payments".
Paste the credential | The fields come from the provider: an Account SID and auth token for Twilio, a secret key for Stripe, a token for GitHub. Secret fields are typed hidden.
It is proven first | Before anything is stored, the platform makes one read-only call to the provider with that credential. If the provider rejects it, nothing is saved and you are told why.
It is locked away | An accepted credential goes into a vault that belongs to your environment alone. Only a four-character hint stays on the card so you can tell connections apart.
```

## Where the credential lives

Each environment gets its own Azure Key Vault, made the first time something is connected to it, on Free as on every other plan. Your credentials sit behind their own boundary: nothing shared with any other customer, and closing your environment removes the vault whole.

The credential is never in a page, a response, a log, or the audit trail. Your browser never holds it. When the platform needs to send a text or buy a label as you, it reads the vault itself and calls the provider; that is the whole point of a vault.

## Test and remove

**Test** asks the provider again with the stored credential. If you rotated a key at the provider, the card reads rejected with the provider's own reason, and you reconnect with the new one.

**Remove** deletes the credential from the vault, then the connection. Anything that was using it stops on the next call.

## Who can connect

The owner and admins connect, test and remove. Everyone on the team can see what is connected, by name and hint only. A Shopify store or supplier can be connected on every plan, Free included, and costs nothing. The other accounts on this page come with a paid plan.

## A Stripe account set up through PragOptics

If you do not have a Stripe account, the card opens one for you. Choose Stripe, set up through PragOptics, add your business name if you like, press Set up Stripe, and you are handed to Stripe's own setup pages: your details, your bank account, Stripe's terms. When you come back, the card reads the account's state from Stripe and says it in plain words: setup incomplete (Stripe has not received your details yet), action needed (Stripe wants something, and the row names it, with the deadline when Stripe gives one), in review (Stripe is verifying what you gave, nothing to do until it answers), payments on (you can take payments while payouts wait on one more thing), or active (payments and payouts both on). Active means Stripe has verified you; the card never says it before Stripe does.

The account is yours. You sign in to it at dashboard.stripe.com like any Stripe account, you pay Stripe's fees, Stripe collects your details and bears the risk on payments, and the platform is never in your money. No credential is stored for it: the platform acts on it through Stripe's platform program with the account's id, and only for what you ask from the software. Remove takes the connection off this environment and leaves the account with you.

## Twilio: your own account, authorized to the platform

Twilio works the other way round from Stripe: the platform does not open a Twilio account for you. Twilio's rule is that you connect an account you already have, and it must be an upgraded one. Press Connect your Twilio account, sign in at Twilio, and approve PragOptics on Twilio's own authorization page. Twilio then creates a subaccount for the platform inside your account and sends you back here. The platform sends messages and buys numbers on that subaccount with its own credentials, never yours, and Twilio bills you directly for what it does. Your token is never handed over.

The row reads connected, not authorized, declined, suspended or disconnected, in Twilio's words. Check status asks Twilio again. Revoke the authorization in your Twilio Console at any time; Twilio tells the platform, the row reads disconnected, and Remove clears it. Connect again reopens Twilio's page.

## Shippo: your own account, created or signed into at Shippo

Shippo works like Stripe. Press Connect Shippo and Shippo's own page signs you in, or creates your Shippo account right there if you have none, takes your billing details, and asks you to authorize Shippo. You come back with the account connected. The platform holds an access token Shippo issued for PragOptics, in this environment's vault, never shown, and buys labels on your account with it. Shippo bills you directly for every label, and the account is yours in Shippo's dashboard. Check status asks Shippo again; if Shippo no longer accepts the platform's access, the row reads disconnected, and Remove clears it.

Continue setup shows only while Stripe still needs something from you and opens a fresh Stripe setup page for exactly that; the link it uses is single use and expires in minutes, so it is never emailed. Check status asks Stripe for the account's state again, and Stripe also tells the platform on its own whenever the account changes, so a review that takes days shows up on the row when Stripe decides, without you pressing anything. If you disconnect PragOptics from inside your Stripe Dashboard, the row says so; Remove clears it, and the account stays yours. Stripe's own messages come through as Stripe wrote them when a verification fails, so you see the same reason Stripe would show you in its Dashboard.

## A Shopify supplier: their store, connected to your environment

Drop shipping without a middleman. Your store is here on PragOptics; your supplier already runs a Shopify store. This part is free on every plan, for you and for the supplier, and you need no Shopify account.

Choose Shopify store or supplier, type the supplier's business name, press Continue, then **My supplier manages it**. The page makes a link for that supplier: email it from there, or copy it. They open it in the browser where they are signed in to Shopify, read what they are approving, and press Approve relationship. The row reads connected, and **Sync products** copies their catalog into this environment as plain rows, ready to put on your site. When the Shopify store is your own, choose **I manage this store** instead and approve it yourself.

```flow
New order | On the supplier's row, press New order. Pick the product and the quantity, and type your customer's address.
Prepare the order | PragOptics puts the order into the supplier's Shopify store as a draft. Nothing is charged by that.
Pay at their checkout | The order's row opens the supplier's own Shopify checkout. You choose the shipping there, and you pay the supplier there.
They send it | The supplier ships to your customer from their own Shopify. The row says paid, then sent, with the tracking number.
```

These are two sales. Your customer buys from you, on your store. You buy from the supplier, at the supplier's own Shopify checkout, at their price and with their shipping.

The supplier's store stays theirs and your relationship with them stays yours: their prices, their charges, their shipping and returns, agreed between you and them the way they always were. The platform is never in the money. The access the supplier's store gave is kept in a vault made for that store, and the proof that this supplier approved you in your environment's own vault. PragOptics uses them only to read their products, to prepare your orders, and to read whether those orders are paid and sent. **Remove** ends the approval and deletes the copied products. Two customers of the same supplier hold two separate approvals, and the supplier can end either one from PragOptics in their Shopify admin.

## Microsoft 365: your organization's SharePoint, for the software

This is how the software imports SharePoint lists and Excel workbooks. Nothing is pasted. The owner or an admin picks Microsoft 365, sign in with Microsoft, presses Connect Microsoft 365, signs in at Microsoft with a work or school account in your organization, and approves PragOptics. Microsoft sends you back here, this page finishes the connection, and the row reads connected, with your organization's name and the account that signed in. A personal Microsoft account cannot connect.

Only the person who pressed Connect can finish it, signed in to PragOptics, within ten minutes of signing in at Microsoft. So a Microsoft sign-in page forwarded to someone else can never connect their SharePoint to your environment. If the page was closed before it finished, the row reads waiting to be finished: press Connect again.

**What it reads.** PragOptics asks Microsoft only to read: the signed-in account's profile, and the SharePoint sites, lists and files that account can open. It cannot change or delete anything in Microsoft 365, and it does not read mail. The platform keeps Microsoft's grant in this environment's vault, never shown, and reads only when someone on your team imports or refreshes in the software, or presses Check status here. What they import lands in the software like any other import.

**Whose access it reads with.** Every read uses the access of the Microsoft account that signed in when it was connected, whoever on your team is importing. Everyone with a seat (the owner, admins, developers and members) can import through it; viewers cannot. So connect with an account whose SharePoint access suits the whole team.

**Your administrator's approval.** Most Microsoft organizations let only an administrator approve an app that reads SharePoint. If yours does, the row reads needs your Microsoft administrator. Press Approve for my organization: Microsoft's approval page opens, your organization's Microsoft administrator signs in there and approves PragOptics once for everyone in it, and you come back here. Then press Connect. If PragOptics set up your Microsoft organization for you, PragOptics holds its administrator account, so the row reads PragOptics is approving instead: PragOptics approves it, the owner gets an email when it is done, and then you press Connect.

**Live only.** Microsoft has no test mode, so Microsoft 365 connects on the live lane. While you work in the sandbox, the software reads through the live connection; the sandbox card says so and offers no door.

**Check status and Remove.** Check status asks Microsoft again with the stored grant. If the grant has ended (for example the account was disabled, or an administrator reset its password or removed PragOptics), the row reads disconnected with the reason, and Connect again signs in anew. Remove deletes the grant from the vault, and PragOptics no longer reads from your Microsoft 365. The approval itself stays in your Microsoft organization until one of its administrators removes it there.

**A Microsoft credential pasted in before.** Microsoft 365 is no longer connected by pasting a tenant ID, client ID and secret. A row pasted in that way before still lists, checks and removes, but it reads not used: the software reads only the connection made through PragOptics. Connect Microsoft 365 as above, then remove the pasted row.

## Google: your assistants on your own Gemini account

Your assistants can answer on your own Google account instead of PragOptics' AI credit. Google then bills you for the answers, and shows at its own pages what they cost. The owner sets this up; there is no key to make or paste.

Pick Google Gemini, sign in with Google, and press Sign in at Google. Google asks whether PragOptics may work in your Google Cloud: tick that box and approve. You come back here and a window opens. It says at every moment what stands and whose turn it is.

```flow
Sign in | You sign in at Google and approve PragOptics, once.
Set it up | You press one button. PragOptics makes a project in your Google account only for your assistants, named PragOptics assistants, and switches Gemini on in it. You may also name a project you already have.
Billing | If you have a billing account at Google, it is linked. If you have none, the window opens Google's page where you add your card and buy the first credit, usually at least $5. Come back and it goes on by itself.
First answer | PragOptics asks Gemini one real question. Only when it has answered does the account read connected.
```

**What PragOptics does in your Google account.** It makes that one project, or uses the one you named, switches Gemini on in it, links the billing account you chose, and asks Gemini what your assistants ask. Your other projects are listed for you to choose from and are not changed. The permission Google gives is kept in this environment's vault and is never shown.

**Google's free tier.** Google also answers without a payment method. Then it may read what your assistants are asked and what they answer, and uses it to improve its products; Google asks you to send nothing confidential or personal there, and does not allow it for websites with visitors from the European Economic Area, Switzerland or the United Kingdom. The window says so before you choose it. With a payment method Google does not use your questions and answers for its products.

**If it stops answering.** Check status asks Gemini a question again. When the credit at Google is used up, the row reads not answering and says why; press Go on and it opens the page where you buy more. An empty credit does not disconnect the account.

**Remove** deletes the permission from the vault, and your assistants answer as they did before. The project stays in your Google account; delete it there if you no longer need it.

## What is not here yet

A database of your own (a Postgres connection string) arrives with the database adapter, once the platform can prove such a string works before storing it. Every provider on the card today is checked for real before it is saved.

## GitHub, the PragOptics app

Pick "GitHub, install the PragOptics app" and press Install on GitHub. GitHub asks where to install it, your account or an organization, and which repositories it may reach; you come back here and the row says who installed it and what it reaches. Nothing is pasted and nothing is stored: whenever the platform archives this environment to one of those repositories, or imports from one, it asks GitHub for a short-lived token of its own. Remove the app at GitHub any time, under your account's applications, and the connection says the app was removed. A pasted token still works the old way for an account the app is not installed on.
