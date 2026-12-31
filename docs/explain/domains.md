# Connecting a domain

A domain you own can open what you published from the Studio, or the Studio itself. The Domains card starts with one question: **I already own a domain**, or **I need a domain**.

## If you already own a domain

The card shows the ways in. Pick the one that matches how much you want the platform to do.

**Link PragOptics.** Works with any registrar. Type the domain and press **Add**. The card gives you one TXT record to add where you manage the domain's DNS; add it, then press **Verify**. Nothing else changes, the platform never needs your registrar login, and you keep managing every other record yourself.

**Use a connected registrar.** Shown when you have connected a Spaceship, GoDaddy or Cloudflare account under Connected accounts. Pick the account, type the name and press **Link**. The platform checks the name is really in that account, then writes every record the name needs itself: the proof record, the ones that connect it, and later the ones that carry your mail. Nothing to paste.

**Let PragOptics run it.** For when you want the platform to handle the whole domain. Press **Manage its DNS here**: the platform copies the records the domain carries today, shows them to you, and once you say so, points the domain at the platform's own DNS. The domain still belongs to you and stays registered where you bought it: nothing is transferred, and you can hand it back any time.

## If you need a domain

Choose **I need a domain**, type the name and press **Check**. The card says whether it is free, what the registrar charges for the first year and what it renews at, with no markup. **Continue** takes you to the contact details and payment; **Try another** checks a different name. Its records are kept by the platform, so there is nothing to point anywhere.

## How it goes

```flow
Add | Type the name, e.g. www.example.com, and press Add. You get one TXT record to add where you manage the domain's DNS: a name and a value.
Verify | Add that record, then press Verify. The platform reads the record back. That is the whole proof of ownership.
Put it live | Choose what you published and press Put it live. It opens at the name and its www over HTTPS, with certificates Azure issues and renews.
```

A name under a domain whose records PragOptics keeps, like shop.example.com when example.com's are, needs no record from you. Press **Add**: PragOptics writes the record with the domain's others and the name is connected.

## Where the record goes

At whoever holds your domain's DNS: your registrar, or a DNS service if you moved it. Look for DNS settings, DNS records, or zone editor. Add a record of type TXT with the name and value the card shows. Some registrars want only the part before your domain in the name field; the card's name is the full record name.

DNS changes usually show within minutes and can take up to an hour. Verify checks the record now, and the platform checks again once a day, so a record you add later is found without pressing anything.

## What can go wrong

The record is not there yet. Wait a little and press **Verify** again.

A record exists but carries a different value. Compare it with the card; the value must match exactly.

The name is already added to another environment. One environment holds a name at a time. Remove it there first.

A verified domain whose record later disappears is marked failed after three daily checks. Put the record back and press **Verify**.

The plan is full. Each plan holds a set number of domains (see What it costs). When they are all in use, the card says "This plan holds 1 domain, all in use" (or its number), with See plans, in place of Add a domain.

## The Studio at your name

A name holds one thing at a time: something you published, or the PragOptics Studio itself.

On a verified name with nothing on it, the link icon opens the Studio there instead. Press it and confirm "Open the Studio at example.com?", or Keep it to back out. Nothing connects the Studio to a name on its own.

If you keep the name's DNS yourself, the card then shows two records to add: a TXT record at asuid.your-name that proves the name to Azure, and a record that points the name at the Studio (a CNAME for a name like studio.example.com, an A record for example.com itself). If the platform holds the name's DNS, it writes both itself.

While Azure issues the certificate, usually a few minutes, the button reads **Check**. When it is done, the card reads "The Studio opens at" your address. If it does not finish, the card says why in plain words, with Azure's own sentence under "What Azure said", and the button reads **Try again**.

The x icon disconnects the Studio from the name at any point and asks once: "Disconnect this domain?". The name stays added and verified. Disconnecting does not remove records already written where the name's DNS is kept.

While the Studio is at a name, the path for what you published is hidden: disconnect the Studio first to put something there. While something you published is on a name, the Studio choice is hidden, and the platform never connects that name to the Studio on its own.

## Putting what you published live at the name

Anything you published from the Studio, a website, a web app or anything else, can open at a verified name. On the name's row the card shows **Published**, what it will put live (a dropdown when you published more than one); **Now at**, a link to its own address, where it is published today; and **Goes live at**, the names that will open it: the name and its www, or the name alone for any other subdomain. Press **Put it live**. The card reads "Putting it live at" the name while it works, and **Check** asks again; if it does not finish, it says why and the button reads **Try again**. The x icon takes it off the name after asking once; it stays published at its share address.

Everything you put online for everyone is public at its own address.

Nothing published yet? The card offers **Open the Studio**.

### A site for your team only

A website or app you put online from the Studio with **Put it online for your team** has no address of its own, so it opens nowhere until a name of yours serves it. The card marks it **for your team only**. Whoever opens the name sees one button, **Sign In**. The people of this environment sign in with their own PragOptics account, in any role, and stay signed in there for twelve hours; everybody else is turned away, and no file of the site leaves before that. Somebody you take off the team is out within five minutes. To sign out on a shared computer, open the name with `/_team/out` behind it.

Going live costs nothing. Its visitors count against your plan's monthly bandwidth; past that, the site pauses until the first of the month, or the overage is billed at $0.20 per GB if you turn that on.

## Let PragOptics run it, step by step

Type the domain and press **Manage its DNS here**. The platform looks the domain up, copies every record it can find (its own lookups, the DNS host's scan, a zone file you paste, names you add with **Add**), and shows you the copy, grouped as Website, Email, Verification and Other. Nothing has changed for the domain at this point. Each record can be changed or removed and **Add a record** adds one, so the copy is right before anything is switched.

When you press **Switch to PragOptics**, the platform points the domain at the DNS it runs. For a name registered through PragOptics at Spaceship, attached from PragOptics's Spaceship account, or held in a Spaceship account you connected, it sets the nameservers itself. Otherwise it shows you the lines to paste where your registrar says nameservers, and you press **I did it**. The card reads Checking until the internet answers from the new nameservers: usually minutes, sometimes a day, and up to two days for a name whose records are kept in Spaceship's DNS. Everything keeps working while you wait; **Check now** looks again. Then it reads DNS managed here, and email, your website and your software's address are set from the card from then on. The domain itself stays where you bought it; nothing is transferred and nothing is charged.

A domain bought through Microsoft 365 and still registered there cannot be moved this way: Microsoft does not allow its nameservers to change. The card says so, and the platform keeps giving you the records to add there. Once such a domain is registered somewhere else, at Spaceship through PragOptics for example, it moves like any other: its records are copied while it still answers from Microsoft 365, and the switch sets its new nameservers.

Press **Hand DNS back** to undo a move. The platform refuses while the domain still answers from it, so nothing breaks: the old nameservers go back first. For a name held at Spaceship through PragOptics, **Switch back** sets the nameservers it had before, after asking once. For any other name, set the old nameservers again where you bought it (the card shows them). Wait for the change, then hand the DNS back. The copy at the platform's DNS host is removed.

## Changing a domain's records

When a domain's records are kept by the platform (after a move, for a domain registered here, or for one attached with its DNS at Spaceship), the card lists them with **Show the records**, on a domain with other names under it too. They are grouped by what they are for, Website, Email, Verification and Other, with a filter for each group and a choice of List or Cards. Everyone on the team can read them; the owner, an admin, a developer or a Live Agent working for the environment changes them.

**Add a record** opens a form: the kind (A, AAAA, CNAME, MX, TXT, SRV, CAA or NS), the name, the value, and how long resolvers may keep it. The pencil on a record opens the same form under that record, and the trash asks there before it removes it. What happened is said under the record too.

The platform checks a record before it is written and says in words what is wrong and in which field: an A record without an IPv4 address, a CNAME on a name that carries other records, a record that is already there. After each change it reads the record back from the DNS host and says so if the host did not take it. The turning arrows beside **Add a record** read the list again.

Before a record your email, your website or a verification depends on is changed, the card names what would change and what the record carries, and asks once. The record that proves the domain is yours cannot be changed here; it shows a lock. A domain whose records are in your own registrar account (a linked registrar) is changed there.

## Linking your registrar

Linking is for a domain you hold at Spaceship, GoDaddy or Cloudflare. Connect that account under Connected accounts with the key it asks for. The key is checked with the registrar and kept in your own vault; it is never shown again.

On the Domains card, choose **Use a connected registrar**, pick that account, type the name and press **Link**. The platform asks the registrar whether the name is in the account and whether it serves the name's DNS. A name that points at nameservers elsewhere cannot take records there; the card names them, and you either point the name back at the registrar's own nameservers or add it with **Link PragOptics** instead.

The platform then writes the proof record itself and reads it back. Usually the name reads verified at once; if DNS needs a moment, press **Verify** in a minute or leave it, the platform checks daily.

**Unlink** hands the records back to you. The name stays added and verified, and nothing at the registrar is changed. If the connected account is removed, the card says so; link the name through another account or unlink it and manage its records yourself.

## Registering a new one here

If you do not have a domain yet, the card registers one for you. It is registered through Spaceship, Inc., an ICANN-accredited registrar; PragOptics is not a registrar and registers the name for you through Spaceship. Type the name you want and press **Check**; the card says whether it is free, what the registrar charges for the first year and what it renews at. That price is passed through with no markup: you pay what the registrar charges, plus any sales tax, as an ordinary order on your account with a receipt. Your name and address go to Spaceship and the registry as the domain's contact; that is what makes the domain yours.

The registry records a contact for every domain: a name, an email, a phone number and a mailing address. The card takes those from your billing details, and you can edit them if the domain should be registered to someone else. The domain is registered in your name, not ours. Privacy protection is on, so the public record shows the registrar's proxy instead of your details.

Registration takes a few minutes. The domain then appears on the card as verified, with its DNS held by the platform, so nothing needs pointing anywhere. If the registry refuses the contact, **Fix the contact** lets you correct it and **Try again** sends it again. If the registry cannot complete a registration, nothing is registered and you get an email: a hold on your card is released, or, if you were charged, support refunds it in full.

## Renewing it each year

A domain registered here, or attached here from PragOptics's Spaceship account, renews each year while its owner has a card on file. No subscription is needed: with no plan, add your billing details and a card on the domain's own line. The card is charged about a month before the year ends, not when you add it.

The charge is the registrar's renewal price that day, with no markup, plus any sales tax due. Paid, the domain renews, and you get an email with the receipt. Not paid, auto-renew at the registrar goes off, so the domain ends with its term unless the renewal is paid. You get an email with a button to pay, then another 14, 7 and 1 days before the end and the day after it, and the card is tried again each time. Another card put on your account pays it too. Once it is paid, auto-renew goes back on and the domain renews.

With no card on file, auto-renew is off and the domain ends with its term. You get one email about it right away, and again 60, 30 and 7 days before the end.

Turn off **Renew automatically each year** and the domain ends with its term; a renewal invoice still open is canceled. A year you have already paid for still renews. A domain that has ended can be kept for about 30 more days by paying for it, though its website and email can stop within days. After that it is given up, and anyone can register it.

The domain's line on the card says where it stands: the day it renews or ends, the price, and whether the next year is paid.

## A domain your Live Agent attaches

A domain already held in PragOptics's Spaceship account, for example one transferred there for you, is added to your environment by the Live Agent you requested, or by PragOptics staff, with the **Attach** box on this card. Customers do not see that box. Attaching turns Spaceship's own auto-renew off first, so the domain cannot renew unpaid while it is being added; with a card on its owner's account it goes back on right away, and it renews like any other (Renewing it each year, above). Its DNS stays exactly as it is until something is put live on it or the Studio is opened there. An attached domain counts against the plan's domains like any other: when they are all in use, the Attach box is not shown, and the platform refuses an attach.

The same agent, or PragOptics staff, takes an attached domain off the environment again with **Detach**. The domain stays in PragOptics's Spaceship account with its auto-renew turned off; its records and nameservers are not touched. Detach is refused while the domain's DNS move is under way (hand its DNS back first), while it is the verified domain the environment's licensing and mail depend on, and while a year its owner paid for has not renewed yet.

## Transferring a domain away

A domain held at Spaceship is yours to take to any registrar. On the card, the owner, or the Live Agent they requested, presses the lock icon (Transfer this domain), then **Unlock and show the transfer code?** to confirm. The platform unlocks the domain at Spaceship and shows its transfer code once, with a button to copy it, and the date the code expires when Spaceship gives one. Give the code to the registrar you are transferring to: it starts the transfer, and Spaceship has up to five days to release the domain. The code is not stored or emailed; press **Transfer** again to see it again.

A domain held at Spaceship has no Remove button: it is never deleted from here. Transfer takes it elsewhere, and turning off **Renew automatically each year** lets it end with its term. Once Spaceship no longer lists it, for example after a transfer, its line says so and **Remove** takes it off the card.

## What it costs

Adding a domain you own costs nothing extra. Each plan holds a set number: one on Free, five on User, twenty on Partner, fifty on Super. Registering a new domain through PragOptics passes the registrar's price through with no markup, and the domain is yours.

## The platform owner's Domains page

The platform owner has a Domains page among the staff desks. It lists every environment's domains from the platform's own records: who writes each name's records, where a move stands and, for a name held at Spaceship, what Spaceship last said about its registration (when it expires, the transfer lock, the registrant's verification, a suspension) and whether it renews or ends, and why: its owner's card, this year's payment, or its owner's own choice. Spaceship is read once a night and when **Check at Spaceship** is pressed; anything wrong is also raised on Needs attention.

The names the platform itself answers at, pragoptics.com among them, cannot be added to an environment's Domains card, so they are run from this page. **Copy its records** copies what the internet answers for the name, and a DNS records file pasted from where the name lives now, into Spaceship's DNS; nothing is switched by a copy. **Show the records** lists them, with the same Add, change and remove as on the card. **Switch to Spaceship's nameservers** is refused until the copy holds every record the internet answers today, and names what is missing; it asks once, keeps the nameservers the name had, then sets Spaceship's own. **Switch back** sets the earlier ones again. The page shows a name's nameservers and DNSSEC as the registry itself has them, the moment they change; when the registry does not answer it shows the nameservers as Spaceship last answered and says so. Spaceship has no API call for DNSSEC, so the platform reads it at the registry and cannot set it; Spaceship turns it on by itself for a name on its own nameservers. If the registry shows a name of the platform unsigned, Needs attention carries that as its own item, says where it is set, and closes the item by itself once the registry shows the name signed. No mail waits on it. Each step is kept under What was done.
