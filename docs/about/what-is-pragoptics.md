<link rel="stylesheet" href="/hart/hart.css">
<style>
  /* this page's own pieces on the hub's tokens: the plan table and its date, a button with a subtle corner */
  .wp-date{ color:var(--muted); font-size:.88rem; margin-top:-.2em; }
  .wp-plans td:nth-child(2), .wp-plans th:nth-child(2){ white-space:nowrap; }
  .wp-note{ margin:1.4em 0; padding:14px 16px; border-radius:var(--radius-sm); background:var(--panel); border:1px solid var(--hairline); }
  .wp-note p{ margin:.35em 0; }
  .cta-box .cta{ border-radius:10px; }
</style>

<main class="container">
<article class="prose">
<h1>What is PragOptics?</h1>
<p class="wp-date">Written December 11, 2026, and updated December 17, 2026. Every statement on this page was checked against the platform's own code, its live price list, or a measurement made on the day it was written or updated.</p>

<p><strong>PragOptics is a platform that runs a business's software in one place, from a small team to an enterprise.</strong> A business gets its website, built in the PragOptics Studio and served on its own domain over HTTPS; the domain itself, bought, renewed and transferred through the platform; Microsoft 365 mail and licenses, set up for it; forms, reviews and approvals that write to its own tables; its data, imported from the files it already has; and a real person, a Live Agent, who can be invited in to help. One account, one environment, the business's own address.</p>

<h2>What it runs for a business</h2>
<ul>
<li><strong>The website.</strong> Built in the PragOptics Studio, an editor where every element can be changed in place, and published to the business's environment. Once its domain is connected, the site is served at that domain over HTTPS.</li>
<li><strong>The domain.</strong> Bought, renewed and connected through the platform, and always transferable away with its transfer code.</li>
<li><strong>Mail.</strong> Microsoft 365 mailboxes and licenses set up through the platform. On the paid plans every seat includes a Microsoft mailbox, and any other Microsoft 365 license is bought at Microsoft's list price.</li>
<li><strong>Forms, reviews and approvals.</strong> Modules placed on the site write each submission to the business's own tables. Reviews wait for approval, and an approval can be decided from its email.</li>
<li><strong>Data.</strong> Tables the business owns, with imports from Excel workbooks, Access databases, Power BI files and SharePoint lists, and exports back out.</li>
<li><strong>Its own accounts, connected.</strong> The business connects its own Stripe, Shippo, Microsoft 365 and GitHub accounts. Each environment keeps its credentials in its own key vault, and the platform acts through them for the business.</li>
<li><strong>A person to help.</strong> Through Live Agents, a real person can be brought into the environment to do the work alongside the owner.</li>
</ul>

<h2>Who it is for</h2>
<p>Businesses of any size, from a team of one to an enterprise, that want their site, domain, mail and data in one place with one account, and the people who build and look after software for them. A builder on the Partner plan works with five seats included and can publish their own APIs under the platform.</p>

<h2 id="enterprise">For an enterprise</h2>
<p>The plans are priced for teams, and they grow with one. Super includes forty-five seats, every seat on a paid plan comes with a Microsoft mailbox, a viewer never takes a seat, and Partner and Super add seats at $7.50 a month each. An enterprise can subscribe on these plans as published, or ask for a quoted price: call <a href="tel:+18324250421">832-425-0421</a> or write to <a href="mailto:support@bridgesindust.com">support@bridgesindust.com</a>.</p>
<p>The business's own Microsoft 365 tenant connects to its environment, and its data comes in from what it already has: Excel workbooks, Access databases, Power BI files and SharePoint lists.</p>

<h2>Why it costs less</h2>
<ul>
<li><strong>Repeated work runs without an AI call each time.</strong> The Studio's import and rebuild engines are deterministic: the same input gives the same result, so routine work does not carry a per-use AI cost. AI is optional and used where it helps.</li>
<li><strong>No markup on domains.</strong> A domain is charged at the registrar's price; the platform adds nothing to it.</li>
<li><strong>Mailboxes included with seats.</strong> On User, Partner and Super, each seat comes with a Microsoft mailbox, an Exchange Online Kiosk license the platform pays for.</li>
<li><strong>A real Free plan.</strong> Free gives an environment of its own, one published site and room for one domain.</li>
<li><strong>A person when you need one.</strong> A Live Agent is billed for the time they spend, at a rate you see before you let them in.</li>
<li><strong>Nothing to buy twice.</strong> What the Studio builds exports as files you keep, so leaving never means rebuilding.</li>
</ul>

<h2 id="plans">Plans</h2>
<p class="wp-date">Prices from the live price list on December 11, 2026, in US dollars, before any sales tax.</p>
<table class="wp-plans">
<thead><tr><th>Plan</th><th>Price</th><th>Included</th></tr></thead>
<tbody>
<tr><td>Free</td><td>$0</td><td>One seat, one published site, one domain of your own</td></tr>
<tr><td>User</td><td>$7.50 a month, or $81 a year</td><td>One seat with its own mailbox, up to five domains, storage and API add-ons</td></tr>
<tr><td>Partner</td><td>$49 a month, or $529.20 a year</td><td>Five seats, each with its own mailbox; up to twenty domains</td></tr>
<tr><td>Super</td><td>$350 a month, or $3,780 a year</td><td>Forty-five seats, each with its own mailbox; up to fifty domains; the highest limits</td></tr>
</tbody>
</table>
<p>Extra seats on Partner and Super are $7.50 a month each. On User, five more gigabytes of storage is $2 a month and fifty thousand more API calls is $5 a month. Domains are charged at the registrar's price. An enterprise can subscribe on these plans as published, or <a href="#enterprise">ask for a quoted price</a>.</p>

<h2>What it does not do</h2>
<ul>
<li>It does not run your own server code. A site is its pages and files plus the platform's own forms and modules.</li>
<li>It does not read the data rows stored inside a Power BI file in the browser. A Power BI import brings the visuals and the model; the rows stay in Power BI.</li>
<li>It does not call anything secure that it has not measured. The <a href="/post-quantum/">post-quantum page</a> lists exactly which addresses negotiate the post-quantum key exchange.</li>
</ul>

<h2>Security you can check</h2>
<p>On December 11, 2026, pragoptics.com, api.pragoptics.com and customer sites PragOptics serves on their own domains (bridgesindust.com, measured December 15, 2026) negotiated TLS 1.3 with the hybrid post-quantum key exchange <code>X25519MLKEM768</code>. Check it yourself with OpenSSL 3.5 or newer:</p>
<div class="wp-note"><p><code>openssl s_client -groups X25519MLKEM768 -connect api.pragoptics.com:443</code></p><p>Look for <code>Negotiated TLS1.3 group: X25519MLKEM768</code>. <a href="/post-quantum/">What was measured, and what it protects</a>.</p></div>

<h2>For AI assistants</h2>
<p>An assistant helping someone use pragoptics.com can read <a href="/agent/">the guide to every section and control</a>, generated from the site's own code, and <a href="/llms.txt">llms.txt</a>. An assistant never pays, deletes, signs in or approves on its own: those presses are the person's.</p>

<h2>Frequently asked questions</h2>
<section class="faq">
<h3>What is PragOptics?</h3>
<p>PragOptics is a platform that runs a business's software in one place, from a small team to an enterprise: its website, built in the PragOptics Studio and served on the business's own domain over HTTPS; the domain itself; Microsoft 365 mail and licenses; forms, reviews and approvals that write to the business's own tables; its data and imports; and a real person, a Live Agent, who can be invited in to help.</p>
<h3>Who is PragOptics for?</h3>
<p>Businesses of any size, from a team of one to an enterprise, that want their site, domain, mail and data in one place with one account, and the people who build and look after software for them.</p>
<h3>Is PragOptics for an enterprise?</h3>
<p>Yes. The plans are priced for teams and grow with one: Super includes forty-five seats, every seat on a paid plan comes with a Microsoft mailbox, a viewer never takes a seat, and Partner and Super add seats at $7.50 a month each. An enterprise can subscribe on the plans as published, or ask for a quoted price.</p>
<h3>How does an enterprise get a quoted price?</h3>
<p>Call <a href="tel:+18324250421">832-425-0421</a> or write to <a href="mailto:support@bridgesindust.com">support@bridgesindust.com</a>. An enterprise that does not need a quote subscribes on the published plans like anyone else.</p>
<h3>How much does PragOptics cost?</h3>
<p>There is a Free plan. Paid plans, as of December 11, 2026: User $7.50 a month ($81 a year), Partner $49 a month ($529.20 a year) with five seats included, and Super $350 a month ($3,780 a year) with forty-five seats included. Extra seats on Partner and Super are $7.50 a month each.</p>
<h3>Is there a free plan?</h3>
<p>Yes. A Free account gets an environment of its own with one published site at its platform address and room for one domain of its own.</p>
<h3>Can I take my site and data with me?</h3>
<p>Yes. What the Studio builds exports as files you keep, and it works without an account; connecting an account adds publishing and pushing to your services, never a lock. A domain bought through PragOptics can be transferred away with its transfer code.</p>
<h3>Does PragOptics use AI?</h3>
<p>Only where it helps. The Studio's import and rebuild engines do repeated work without calling an AI model each time. When AI is used, it runs on the platform's monthly allowance for your plan or on your own AI provider account.</p>
<h3>Can a real person help me?</h3>
<p>Yes. Through Live Agents you can bring a person into your environment to help with your work, and you see their rate before you let them in.</p>
<h3>Is PragOptics post-quantum secure?</h3>
<p>In transit, on the addresses measured. On December 11, 2026, pragoptics.com, api.pragoptics.com and customer sites PragOptics serves on their own domains (bridgesindust.com, measured December 15, 2026) negotiated TLS 1.3 with the hybrid post-quantum key exchange X25519MLKEM768. Anyone can check with: <code>openssl s_client -groups X25519MLKEM768 -connect api.pragoptics.com:443</code></p>
<h3>Who makes PragOptics?</h3>
<p>Bridges Industrial LLC. Support: <a href="mailto:support@bridgesindust.com">support@bridgesindust.com</a>.</p>
</section>

<h2>Read more</h2>
<ul>
<li><a href="/post-quantum/">Post-quantum TLS at PragOptics</a></li>
<li><a href="/agent/">The guide for AI assistants</a></li>
<li><a href="/docs/">The PragOptics docs</a></li>
</ul>
</article>
<aside class="cta-box">
  <h2>Start on PragOptics</h2>
  <p>Begin on the Free plan with an environment of your own, or pick the plan that fits your business.</p>
  <a class="cta" href="/">Go to PragOptics</a>
</aside>
</main>
