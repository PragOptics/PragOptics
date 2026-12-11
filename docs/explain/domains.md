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

Everything published is public at its own address.

Nothing published yet? The card offers **Open the Studio**.

Going live costs nothing. Its visitors count against your plan's monthly bandwidth; past that, the site pauses until the first of the month, or the overage is billed at $0.20 per GB if you turn that on.

## Let PragOptics run it, step by step

Type the domain and press **Manage its DNS here**. The platform looks the domain up, copies every record it can find (its own lookups, the DNS host's scan, a zone file you paste, names you add with **Add**), and shows you the copy as plain rows: Website, Email, Verification, Other. Nothing has changed for the domain at this point.

When you press **Switch to PragOptics**, the platform points the domain at its own DNS. For a name registered through PragOptics at Spaceship, or held in a Spaceship account you connected, it does that itself. Otherwise it shows you the lines to paste where your registrar says nameservers, and you press **I did it**. The card reads Checking until the internet answers from PragOptics, usually minutes, sometimes up to a day, and everything keeps working while you wait; **Check now** looks again. Then it reads DNS managed here, and email, your website and your software's address are set from the card from then on. The domain itself stays where you bought it; nothing is transferred and nothing is charged.

A domain bought through Microsoft 365 cannot be moved this way: Microsoft does not allow its nameservers to change. The card says so, and the platform keeps giving you the records to add there.

Press **Hand DNS back** any time. The platform refuses while the domain still answers from it, so nothing breaks: set the old nameservers again first (the card shows them), wait for the change, then hand it back. The copy at the platform's DNS host is removed.

## Linking your registrar

Linking is for a domain you hold at Spaceship, GoDaddy or Cloudflare. Connect that account under Connected accounts with the key it asks for. The key is checked with the registrar and kept in your own vault; it is never shown again.

On the Domains card, choose **Use a connected registrar**, pick that account, type the name and press **Link**. The platform asks the registrar whether the name is in the account and whether it serves the name's DNS. A name that points at nameservers elsewhere cannot take records there; the card names them, and you either point the name back at the registrar's own nameservers or add it with **Link PragOptics** instead.

The platform then writes the proof record itself and reads it back. Usually the name reads verified at once; if DNS needs a moment, press **Verify** in a minute or leave it, the platform checks daily.

**Unlink** hands the records back to you. The name stays added and verified, and nothing at the registrar is changed. If the connected account is removed, the card says so; link the name through another account or unlink it and manage its records yourself.

## Registering a new one here

If you do not have a domain yet, the card registers one for you. It is registered through Spaceship, Inc., an ICANN-accredited registrar; PragOptics is not a registrar and registers the name for you through Spaceship. Type the name you want and press **Check**; the card says whether it is free, what the registrar charges for the first year and what it renews at. That price is passed through with no markup: you pay what the registrar charges, plus any sales tax, as an ordinary order on your account with a receipt. Your name and address go to Spaceship and the registry as the domain's contact; that is what makes the domain yours.

The registry records a contact for every domain: a name, an email, a phone number and a mailing address. The card takes those from your billing details, and you can edit them if the domain should be registered to someone else. The domain is registered in your name, not ours. Privacy protection is on, so the public record shows the registrar's proxy instead of your details.

Registration takes a few minutes. The domain then appears on the card as verified, with its DNS held by the platform, so nothing needs pointing anywhere. If the registry refuses the contact, **Fix the contact** lets you correct it and **Try again** sends it again. If the registry cannot complete a registration, nothing is registered and you get an email: a hold on your card is released, or, if you were charged, support refunds it in full.

Thirty days before each term ends, the renewal is billed to your account at the registrar's current renewal price, and you get an email. The domain renews once that invoice is paid; the registrar never renews it on its own. If the invoice is still unpaid a week before the term ends, you get a reminder, and an unpaid domain is not renewed. Renewal is billed to your PragOptics subscription, so without an active subscription it is not renewed either. Turn off **Renew automatically each year** and nothing is billed; the domain ends with its term.

## A domain your Live Agent attaches

A domain already held in PragOptics's Spaceship account, for example one transferred there for you, is added to your environment by the Live Agent you requested, or by PragOptics staff, with the **Attach** box on this card. Customers do not see that box. Attaching turns Spaceship's own auto-renew off, so the domain renews only through PragOptics after you pay, billed a month ahead. Its DNS stays exactly as it is until something is put live on it or the Studio is opened there. An attached domain counts against the plan's domains like any other: when they are all in use, the Attach box is not shown, and the platform refuses an attach.

## Transferring a domain away

A domain held at Spaceship is yours to take to any registrar. On the card, the owner, or the Live Agent they requested, presses the lock icon (Transfer this domain), then **Unlock and show the transfer code?** to confirm. The platform unlocks the domain at Spaceship and shows its transfer code once, with a button to copy it, and the date the code expires when Spaceship gives one. Give the code to the registrar you are transferring to: it starts the transfer, and Spaceship has up to five days to release the domain. The code is not stored or emailed; press **Transfer** again to see it again.

A domain held at Spaceship has no Remove button: it is never deleted from here. Transfer takes it elsewhere, and turning off **Renew automatically each year** lets it end with its term.

## What it costs

Adding a domain you own costs nothing extra. Each plan holds a set number: one on Free, five on User, twenty on Partner, fifty on Super. Registering a new domain through PragOptics passes the registrar's price through with no markup, and the domain is yours.
