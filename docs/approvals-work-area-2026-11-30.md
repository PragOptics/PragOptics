# Approvals work-area correction — November 30, 2026

During the authorized blank-module acceptance on support@, the environment was set to Sandbox but the Approvals frontend requested `/environment/approvals` without `lane`. The existing backend defaults omitted lanes to Live. A synthetic product review was accepted in Sandbox and correctly hidden from public reads, but the owner could not see it in the normal approval queue. No Live review was changed.

The frontend now passes the selected environment and explicit `live` or `sandbox` lane on queue reads and decisions. It identifies the work area in the page. A decision is bound to the context that produced its row; a changed selection requires refresh, and stale responses cannot overwrite a newer queue. Backend role and moderation checks are unchanged.

Five regression checks execute the real frontend read/decision functions: Sandbox routing, explicit Live routing, refusal after a context change, late queue response, and an in-flight decision after changing context. Together with the account-context and focused Studio module checks, PRAGOPTICS job `20261130-233208-job-86de8e60` passed 37 tests in 1.47 seconds. Standard-user BelowNormal payload22944/controller26784 exited; zero remaining owned processes were verified. No browser suite or build ran on the laptop.

Deployment and hosted moderation acceptance are separate from these source checks. This corrects the platform approval screen; it does not modify the reference storefront, billing, provider connections or permissions.
