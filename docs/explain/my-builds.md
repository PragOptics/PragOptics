# My builds

What you published to the board from the Studio (Export, then Publish as a module). Each module is one row here, and every version of it is inside that row.

## One module, one row

The row is the version that is on the board now: its number, the day it went on the board, and how many times it is installed. A module that has not reached the board yet is shown by its newest build instead, under Drafts, Awaiting review or Sent back.

## Getting a build on the board

A finished build is a draft only you see: install it in your own environment to prove it, then submit it for review. You can retract it until an operator decides. A build that is sent back shows the reason under it; submitting it again sends the same files, so publish a corrected version from the Studio. A build taken off because it carried data of its own cannot be sent again: take the data out and publish it as a new build.

## A new version

A new version of a module replaces the one on the board once it is approved. It waits for review before anyone else sees it, and you can install it in your own environment right away. While it is on its way, the module's row says so on a line under it, with the one step it waits for: Submit for review, or Retract while it is in review. If it was sent back, the reason is on that line.

Whoever installed the version it replaced keeps that version.

## Version numbers only go forward

Each version that reaches the board has a number after every version before it, and a number is used once. A build whose number was already used, or comes before the newest one, can still be published: the page offers it as the next number, and says which number that is before anything is sent.

## Its versions

The clock on a module's row opens its record under the row:

```flow
Versions on record | Every version that was on the board, newest first: the one on the board now, then each one it replaced, with the day and how many times it is still installed. A version made by a roll back says which version it was made from.
Not on the board | Builds of this module that have not reached the board: a draft, one awaiting review, one that was sent back.
```

Each row has its own buttons, and each says what it does when you point at it:

```flow
Roll back to this version | On a version that was replaced. Publishes it again as the next number.
Submit for review | On a draft whose number is after the newest on record.
Submit it for review as the next number | On a build whose own number was passed. The button names the number.
What changed | On a build awaiting review: what differs from the version on the board.
Retract the review request | On a build awaiting review. It is a draft again.
Remove | On a build that is not on the board. Takes it and its files away for good.
```

A roll back, a publish as the next number and Remove ask first, under their own row, and nothing is sent until you answer. The record stays open afterwards, so you see what changed.

## Rolling back

Roll back to this version publishes an earlier version again under the next number. Nothing is moved and nothing is removed. With 1.0, 1.1 and 1.2 on record, rolling back to 1.1 gives:

- 1.3, made from 1.1, as the newest version.
- 1.2 on record behind it.
- 1.1 and 1.0 on record, as they were.

The new version is reviewed first, as every version is, and 1.2 stays on the board until it is approved. Whoever installed 1.2 keeps it. You can roll back to any earlier version on record, as often as you need.

## An older build that never reached the board

When a newer build of a module is finished, its older drafts that are installed nowhere are removed with their files, so old drafts do not pile up. A draft that is installed somewhere stays, under Not on the board, until you remove it. It can also be published as the next number.

## Removing a build

Remove takes a build and its files away for good. The question says first how many times the build is installed: a site of yours that has it installed may not publish again until you take it off. A version that was on the board is not removed here: it stays on the module's record.
