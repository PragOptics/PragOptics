# How AI works

Your environment has an AI assistant. It writes and edits your site in the Studio, and an assistant you install on a published site answers your visitors from your own knowledge files. Which AI answers is your choice, on the AI page.

## Your own account, or platform credit

There are two ways to run it.

```flow
Your connected account | Connect your own OpenAI, Google, Anthropic or compatible account under Connected accounts. Every answer runs on that account and that bill. Nothing of the platform's limits it; the caps you set per assistant are the only limits.
Platform credit | Buy prepaid AI credit on the AI card. Each answer is priced at the model's rate plus the platform's margin and comes off your balance. Credit never expires.
```

The AI card lets the owner pick which answers: your connected account only, platform credit only, or both in the order you choose. With both, the second answers when the first cannot: your account first and platform credit when it is rejected or unreachable, or platform credit first and your account when the credit runs out. The Studio and your published site both follow that choice.

While an answer is being written on platform credit, the most it can cost is held from your credit. When it is done, only its price is taken and the rest is there again. A question your credit cannot pay for is not asked, and nothing is taken.

## The free taste

On the Free plan, with no account connected and no credit bought, the assistant answers 10 calls a month on the platform, up to 2 cents. Enough to see what it does.

## The switch

AI is off until the team's owner or an admin turns it on from the AI card. Off means every AI call answers that it is off, and nothing is spent.

## Picking a model

The card lists the models you can use, from the fastest and cheapest to the most capable, with what a typical answer costs on each. On platform credit the price shown is what comes off your balance. On your own account it is the provider's own rate, an estimate for your eyes. The Studio chooses the model on every call, so a quick question can run on the cheap one and a page design on the strong one.

## Caps

Each assistant on your site carries a monthly answer cap and a per-visitor cap that you set. On platform credit, each assistant may also be given a share of the balance it may spend. On your own account the caps are yours alone.

## What leaves your environment

The words you send and the knowledge excerpts chosen for the question, and nothing else. They go to the provider that answers: the platform's provider on platform credit, or your own provider on your connected account, under that provider's terms. Data in other environments is never visible to yours.

## AI Agents over your tables

An AI Agent is an AI that reads one of your data tables for you. You name it, pick the table it watches (support cases, form submissions, orders, anything a form or a program writes), tell it what to look for in your own words, and choose when it runs: only when you press Run now, every hour, or every day.

```flow
It reads what changed | Only the records added or changed since its last review, oldest first, fifty at a time.
It reports | A headline, one line per record with how serious it looks and whether a person must look, and the patterns it saw. The report is a row of the table ai-agent-reports in your Data card, with a trace of every record it read: the key, when it changed, and its version.
It mails the team | To the roles you tick (owner, admins, members), from your own mailer. No mailer yet, and the report still lands in the Data card.
It never acts | It reports and says when a person must look. It never answers a customer, changes a record, or approves anything.
```

It runs on whichever AI your environment uses, in the order you set on the card above: your connected account, platform credit, or both. A review on platform credit costs one answer on the model you pick for the agent; on your own account it is your provider's own rate. The Run now button is for owners and admins; everyone on the team sees the reports.
