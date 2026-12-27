# Licenses and mailboxes

Every team seat can have a mailbox, included in your plan from the User plan up. Any other Microsoft 365 license is bought here at Microsoft's list price per license seat, plus sales tax, charged to the owner's card before it is ordered, each license on a bill of its own beside your plan. PragOptics is your Microsoft partner: it orders your licenses through Microsoft's distributor and runs the Microsoft side for you.

## Who does what

The owner decides everything on Licensing and approves every purchase. On the Team tab the owner can give a role more:

```flow
Ask for purchases | Asks the owner to buy a license, add or remove license seats, or end a license. Nothing is bought until the owner approves it.
Give out mailboxes and licenses | Gives and takes back team seats' mailboxes, gives bought licenses to people on the team, and brings every seat up to date in your Microsoft tenant. Buys nothing.
Connect your Microsoft tenant and set up its mail | Connects your Microsoft tenant, adds your verified domains to it and switches your mail to Microsoft.
Accept agreements | Accepts the Microsoft Customer Agreement for your business.
```

Everyone else in a team seat (an admin, a developer or a member) sees Licensing and reads it. Nobody has to ask for a mailbox: the owner, or someone whose role has Give out mailboxes and licenses, gives it. A team member who has none yet can still ask the owner for it here. Viewers do not see Licensing. A request waits under Requests for you on the owner's Licensing tab, the owner is emailed about it, and the person who asked is emailed the answer.

## The licensing account

Before the first license, your business needs a licensing account. The owner creates it once, under your business's legal name, not a person's name. When your billing details on Billing carry a business name, the name box starts with it; the owner checks it, changes it there if it is wrong, and confirms it before anything is created. The owner also gives your business's own website: the account is filed under its domain, and a domain can carry one licensing account, so a website another business already uses is refused with a note under the box. It uses the billing address you gave on Billing, and nothing is charged. The business name can be changed later on the same card; that change does not touch your billing details.

## Your Microsoft tenant

Your licenses and mailboxes live in a Microsoft tenant: your business's own space at Microsoft. The owner names a new one, 3 to 27 letters and digits, which becomes that name followed by .onmicrosoft.com, or gives the ID of a tenant your business already has. A name Microsoft already has is refused, and the card says so under the box.

Once mail or a license is ordered, the tenant's name is fixed. It can change again only if that order is refused, or cancelled before Microsoft makes the tenant. A new tenant is set up by PragOptics with the first order, whether that order is mail or a license; the card says so until Microsoft has made it, then shows the tenant's name and ID. While it is being made, nothing else can be ordered for it; the card says when it is ready.

A tenant PragOptics made is yours. PragOptics keeps its own administrator account in it so your licenses and mail keep working, and you never need that sign-in. Once Microsoft has made the tenant, the owner can ask on the same card for an administrator account of their own, with full control of the tenant. PragOptics makes it, and you are emailed when it is ready. Its first password then waits on the card: press Show the first password, and it is shown to you once and deleted, so keep it somewhere safe until you sign in. It is never sent by email. Microsoft asks you to choose a new password the first time you sign in at admin.microsoft.com.

## Connecting your tenant

Before PragOptics can make mailboxes in your tenant, add your domains to it or switch your mail, the tenant is connected: its administrator approves PragOptics once, for the organization. A tenant PragOptics made is connected by PragOptics, and the card says so; nothing is needed from you.

For a tenant your business already had, the owner, or someone whose role has Connect your Microsoft tenant and set up its mail, presses Connect your tenant. You sign in at Microsoft as an administrator of that tenant, Microsoft shows its approval page for that same organization, you approve, and you come back to the card. The link works once and for ten minutes. A sign-in to a different organization than the one named on the card, or an approval for one, connects nothing, and the card says so. One Microsoft organization connects to one team.

Connected, the card shows the organization, the licenses it holds at Microsoft and how many are in use, and each of your verified domains. If your administrator ever removes PragOptics from the tenant, the card says so and offers Connect it again.

## Your domains and your mail

Each domain you verified on the Domains tab can join your tenant here. Add to tenant asks Microsoft for its proof record: where PragOptics manages the domain's DNS the record is written for you; otherwise the card shows it with Copy, you add it where the DNS is managed, and Check again asks Microsoft to look. Once the domain is in the tenant, new mailboxes can use it.

Switching a domain's mail to Microsoft is its own step. Switch mail to Microsoft first shows exactly what changes: the mail records written, an existing sender record merged rather than doubled, and where the domain's mail goes today. Then you confirm. Where the DNS is managed elsewhere, the records are shown for you to add, and I have added them records the switch once Microsoft's mail server answers for the domain. Mail already in the old mailboxes stays there until it is moved.

Under a domain whose mail is at Microsoft, the card shows its four protections and where each one stands. SPF names the servers that may send for the domain, DKIM signs each email, DMARC tells mail servers what to do with email that only claims to be yours, and DNSSEC keeps the domain's DNS from being forged. PragOptics turns DKIM on, and where there is no DMARC record it writes one that sends such email to spam (p=quarantine). A record you already have is never changed. The DMARC reports go to dmarc@ your domain, a mailbox made for them in your own tenant that takes no place of your plan's mailers. Whatever is not right says what there is to do. Mail does not wait for DNSSEC. The refresh icon reads all four again.

A mailer is a shared mailbox on your own domain that your forms and notices send from. Microsoft takes from half an hour to about an hour after a mailer is made before it lets it send. **Send a test** sends one email to you, and within the hour PragOptics reads in Microsoft's own record whether it was delivered; only then does the mailer read as proven.

Every email from your mailers wears your look. On the **Mail** card, under **The look of the mail**, **Your own mail** is for every email that is about no one site: the test, your store's emails, reports. Set the name, the logo, the colours, the font and the words at the foot there, also before you have a website. Once a website is published, it can follow that one instead: turn on **Follows the website**. Each published site keeps a look of its own for its forms.

## A domain that is in another Microsoft organization

Microsoft keeps a domain in one organization at a time. When you add a domain that is still in another one, its row on the tenant card says so. If that organization is on PragOptics too, the row names it and you can ask for the domain with its mail: write for each person the address they have now, so everyone keeps it, and press **Ask for it with its mail**. The other side gets an email. Nothing changes until it lets the domain go, and you can take the ask back until then. Once the other side has looked, the row also lists what is still yours to do, such as a mailbox that has nobody waiting for it.

If that organization is not on PragOptics, its administrator removes the domain there: Microsoft 365 admin center, Settings, Domains. Then look again on the row.

If your organization is the one that holds the domain, a card at the top of this tab says who asks for it. **See what moves** reads both organizations and lists every mailbox on the domain with how much it holds, what stays with you, and what has to be done before it can move, with whose it is to do. The number of items is Microsoft's own count and includes hidden entries of its own; the copy counts what you see in the folders, so its number is lower. The look also names who opens each shared mailbox today: whoever moves along opens it in the new organization too, and whoever stays behind cannot. Anything in your organization that sends email as an address on the domain, such as a Power Automate flow or a printer, can no longer do so once the domain has left, so give it another sender before then. **Let it go** asks twice. The move then starts by itself late in the evening, when the fewest emails are written, and not before the domain's DNS has been in its new place for two days. The card names the time. **Start now** starts it at once and says what that risks, and **Not yet** takes your press back until it has started.

Before anything of the domain changes, PragOptics tries the new organization with a test name under the domain. That shows two things: that Microsoft already reads the domain's DNS in its new place, and that the new organization takes a new name for its email. Both sides read what is being waited for. The mail arrives as before in the meantime, and the test name is taken out again.

A person who uses Teams has a Teams address on the domain as well, and Microsoft keeps a domain where it is while one uses it. PragOptics moves those addresses off as soon as the domain is let go, while mail still arrives, and lets no mail wait before Microsoft shows them gone. Microsoft changes such an address only while the person has a license with Teams, so keep that license until the card says the address is off. It may go then. The mailbox still needs a license for email until everything has been copied. If Microsoft keeps one for a day, the move stops by itself with everything as it was, and both sides are told.

While the domain moves, an email sent to it waits at the server that sent it and arrives afterwards. The mailboxes are made in the new organization under the same addresses, the domain is made ready for mail there, and then its mail is opened again, usually within a few hours. After that, everything in the old mailboxes is copied over by itself: every folder with its emails, calendar, contacts, tasks and notes. A mailbox's settings are not in its folders, so rules, signatures, automatic replies and who a calendar is shared with are set again in the new one. On a phone or in Outlook, take the old account out and add the same address again with the new password. Both sides read how far it is. If Microsoft does not let the domain go, everything goes back as it was and both sides are told why.

The old accounts stay in the old organization with everything in them, under that organization's own name. Nothing in them is deleted. When everything has been copied and nobody needs them any more, that organization takes their licenses off in the Microsoft 365 admin center. A password is never copied: each person gets their first password for the new mailbox on their own **My mailbox** card.

The mailbox included in a plan is Exchange Online Kiosk: Outlook on the web and the Outlook phone apps, 2 GB. By Microsoft's own table it may not open another mailbox. A person who answers the email of an address such as support@ gets that address on their own mailbox instead, at no extra cost: on the **Mailers** card, pick the person under **Its email arrives in** and press **Save**. Its email then arrives in their inbox, a reply goes out from the address by itself, and for a new email they pick it in Outlook's From field, which Microsoft can take up to an hour to offer. What the address's own mailbox held is copied into a folder of theirs named after the address, your forms and notices go on sending from it, and **Its own mailbox** puts everything back. An address is on one person's mailbox at a time; when several people have to work in the same mailbox, each needs a license that may open it, such as Exchange Online (Plan 1).

## Your own mailbox

Once your seat has a mailbox and the tenant is connected, a card of your own, My mailbox, shows your address and where it stands. If a new Microsoft account was made for you, your first password waits there for you alone: Show my first password shows it once and deletes it, so keep it somewhere safe. Microsoft asks you to choose your own password the first time you sign in at outlook.office.com. It also asks everyone in a new organization to set up a second step, at the first sign-in or within a day: have its Authenticator app on your phone, or another app that makes sign-in codes. Nobody at PragOptics, and no administrator on your team, can see or set your password; if you lose it, Reset my password sets a new first password that waits on the same card, once.

## The agreement

Microsoft asks someone at your business to accept its Customer Agreement before anything is ordered. The owner, or someone whose role has Accept agreements, accepts it while signed in: their name and email are recorded from the account they are signed in with, never typed. A person whose account has no first and last name yet adds them on Profile first. It stands while that person is on the team and their role keeps the switch. If they leave, are suspended or lose it, someone who has it accepts again before the next order.

## A mailbox for every team seat

The owner turns on mail for the team, and nothing is charged; the owner's own mailbox comes first. Then each team seat can be given its mailbox. A mailbox is made only on a domain of yours that is ready for mail, never on your tenant's onmicrosoft.com name. A domain is ready for mail once it is in your tenant, its mail is switched to Microsoft, DKIM is turned on, and it has one DMARC record; PragOptics turns DKIM on and writes the DMARC record for you right after the switch where it manages your DNS, and shows you the records to add where you manage it yourself. Until a domain is ready, a seat that was given a mailbox reads "Waiting for your domain to be ready for mail", and Your domains says what it waits on. Every included mailbox is Exchange Online Kiosk, the same on every plan: 2 GB, for Outlook on the web and the Outlook phone apps, not the desktop Outlook app. A mailbox that has been given reads "Waiting for your Microsoft tenant" until the tenant is connected; then the person is made in the tenant and given the license, at once or on the hourly check, and the card shows their address. A person whose own address is already on a domain in your tenant keeps that account and signs in as always. A mailbox ends when it is taken back, when its seat ends, or when the person becomes a viewer. Once a mailbox ends, Microsoft keeps its mail for 30 days, then deletes it; the person can no longer sign in to an account PragOptics made.

The included mailboxes follow your plan's term. On a monthly plan they are month to month. On a yearly plan they are on Microsoft's 1-year term, counted from the day mail was turned on; if your plan ends or the account closes before that term does, the rest of it is charged to your card, because Microsoft bills it to the end.

## Which license does what

```flow
Exchange Online (Plan 1) | A larger mailbox with an archive, for a person who needs more than the included one.
Microsoft 365 Business Basic | A mailbox plus Teams and the web versions of Word, Excel and PowerPoint, with OneDrive storage.
Microsoft 365 Business Standard | Business Basic plus the Office apps installed on the desktop.
Microsoft 365 Business Premium | Business Standard plus device management and advanced security.
```

A license without a mailbox, such as Copilot or Visio, leaves the person's included mailbox as it is. A license that has its own mailbox, such as those above, takes the place of the included one for that person, and the included one is freed. The person keeps their account, their address and everything in their mailbox. Under **Given to**, each person reads "on at Microsoft" once the license is on their account there, or why it is not on yet.

Some licenses need a base license: Microsoft sells them only to a business whose Microsoft tenant already has one, and the license says which. When none was bought through PragOptics, whoever adds it or asks for it ticks that the tenant already has one; nothing is charged until then. Each new license is checked with Microsoft's distributor before the card is charged, and one refused at that check charges nothing.

Microsoft sells education licenses only to schools and colleges it has approved, and nonprofit licenses only to organizations approved in its nonprofit program. On those licenses the owner asks for Microsoft's approval instead of adding them; approval usually takes up to three business days, and the owner is emailed the answer. Government licenses are not sold through PragOptics.

Prices on the Licenses card are Microsoft's list price per license seat. Sales tax at your billing address is added to every charge, and the exact amount, tax included, is on the button before you press it. Each license has its own plan, chosen when it is added from what Microsoft offers for it on your plan's term: on a yearly plan, licenses are bought on a 1-year term; on a monthly plan, month to month. A bought license is given to a person on the team on Your licenses; its license seats say how many people can hold it.

## How a license is billed

Adding a license charges the owner's card first: the license seats times Microsoft's list price for the plan, plus sales tax. The exact amount is on the button. Only when that charge has gone through is the license ordered, so nothing is ordered that has not been paid for. A declined card orders nothing.

Each license is billed on its own from the day it is bought, and renews on that day each period until it ends: the same day Microsoft renews it.

- More license seats are charged now, for the rest of the current period, and apply now. The exact charge is on the button.
- Fewer license seats take effect on Microsoft's next renewal date for that license. The date is shown on the license, and you keep paying for the dropped license seats until then, and for the day or so after it that Microsoft takes to apply the change, which is added to that license's next bill.
- Ending a license takes effect at the end of what was paid for. A license on a commitment runs, and is billed, to the end of its commitment, even if you end it sooner, because Microsoft bills it for the whole commitment. It stays usable until it ends.
- If a payment fails, it is tried again over the following days and you are told. If it never goes through, the license ends when Microsoft ends it, at the end of its current term, and the rest of that term is charged to your card, because Microsoft bills it to the end; a license on a yearly commitment is charged the rest of the year. If that charge fails too, it is owed: the Licensing tab shows it with Pay now, and new licenses wait until it is paid.
- If Microsoft changes its list price for a license you hold, the new price applies from that license's renewal after Microsoft's change. You are told by email at least 30 days before when we learn of it that early, and as soon as we learn of it when Microsoft's change reaches us later.
- If Microsoft does not complete an order or more license seats after your card was charged, our team looks into the charge and contacts you.

What you were charged for a license Microsoft delivered is not refunded and is not turned into a credit.

## While paused, or after the plan ends

While your environment is paused, or once your plan has ended, Licensing is read only: you can see every license, mailbox and request, and the date each license ends, and nothing is bought or changed. The owner can still decline a request that was waiting.

## What you are not asked to do

You do not buy from Microsoft yourself or manage licenses in a Microsoft portal. What you see on Licensing is the whole of it: the account, the tenant, the agreement, the licenses, the mailboxes and the requests.
