# SharePoint sites

Your app's lists and data can live in your own SharePoint, in your own Microsoft tenant. On this card PragOptics makes a SharePoint site for you, or works in one your business already has. Then the studio's Push to SharePoint puts your app's lists and data into it. PragOptics only ever adds: nothing in SharePoint is deleted, and PragOptics works only in the sites on this card.

## Who does what

The owner decides everything about SharePoint. On the Team tab the owner can give a role more:

```flow
Make and name SharePoint sites | Makes new sites, names sites your business already has, and takes a site off this card. Sees the card's controls.
Connect your Microsoft tenant and set up its mail | Approves PragOptics for SharePoint in your Microsoft tenant, once.
```

Everyone else on the team sees the sites on this card and opens them, and sees none of the controls. A viewer does not see this card. If a request to make or name a site ever reaches PragOptics from someone whose role does not include it, it does not happen: it waits on the owner's Approvals page, with what it is for, and the owner approves it or declines it.

## When your tenant has no SharePoint

A Microsoft tenant has SharePoint only when it holds a Microsoft 365 license that includes it. A tenant with mailbox licenses alone has none. The card then says: Your Microsoft tenant has no SharePoint yet. The owner buys a license that includes SharePoint on the Licensing tab, and the card's Open Licensing button goes there. When your tenant has SharePoint, the card shows the next step.

## Approving PragOptics for SharePoint

Your Microsoft tenant is connected on the Licensing tab. SharePoint asks for one more approval: the owner, or someone whose role has Connect your Microsoft tenant and set up its mail, presses Approve PragOptics for SharePoint, signs in at Microsoft as an administrator of your tenant, and approves in Microsoft's own window. It is the same approval the Licensing tab uses, so nothing else in your tenant changes. Until it is approved, the card shows only that button.

## Making a site

You give the site a name; its address follows from it, and the card shows the address before anything is made. You choose a team site, for lists and files a team works in, or a communication site, for pages many people read. Show me what will be made opens a window with the address, the kind, the owner and the admins, and nothing is made until you press Make the site. SharePoint usually takes about a minute; you can leave the page and it keeps going.

## Who owns a new site, and who else runs it

The site is owned by your own account in your Microsoft tenant: the one PragOptics made for you with your mailbox, or the account at your own address. A site never rests on one person, so two more kinds of people become its admins as soon as it is ready:

```flow
The owner of this environment | Their account in your tenant, so the business can always reach the site.
Your tenant's Global Administrators | The people who run your Microsoft tenant, so a forgotten password or a person who left never locks the site.
```

Each site has its own row on the card: its name and whether it is ready, being made or gone. Pressing a row shows the site's address, owner and admins. The owner adds another admin there: Add an admin, with the person's address in your tenant.

## When your account is not ready

To own a site you need two things in your Microsoft tenant, and the card says which one is missing:

- An account. If you have none, press Ask for my mailbox on the Licensing tab, or the owner gives you your mailbox there. PragOptics makes your account, and your first password waits for you alone on your My mailbox card, shown once. Microsoft asks you to choose your own password the first time you sign in.
- Sign-in turned on. If your tenant's administrator blocked your sign-in, they clear Block this user from signing in for you, in the Microsoft 365 admin center under Users, Active users.

## A site your business already has

Use a site we have takes the site's address, pasted from your browser. PragOptics reads the site first, and only a site in your own tenant can be named. Naming a site does not change who owns it or who can open it; it lets PragOptics work in it.

## Getting into a site

Open the site opens it in SharePoint, where Microsoft asks who you are. A person SharePoint does not know yet sees Request access: that request goes to the site's owners in SharePoint, by Microsoft, not to PragOptics.

## A site that is gone

If a site on the card is deleted in SharePoint, its row says it is gone. Take it off this list removes it from PragOptics only: PragOptics may no longer work in it, and nothing is sent to SharePoint.

## What PragOptics never does

- Delete anything in SharePoint.
- Touch a site that is not on this card.
- Make a site owned by an account that cannot sign in, or by someone other than the person who made it, or, for a request, the person who asked.

## While paused, and in your sandbox

SharePoint sites are real, so the card works on your live environment only. While your environment is paused, or once your plan has ended, you can see your sites and open them, and nothing is made or changed.
