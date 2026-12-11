<link rel="stylesheet" href="/hart/hart.css">
<style>
  /* this page's own pieces, on the hub's tokens: the proof command, the measured table's states, a button with a
     subtle corner rather than the hub's pill */
  .pq-proof{ margin:1.4em 0; padding:16px 18px; border-radius:var(--radius-sm); background:var(--panel); border:1px solid var(--hairline); box-shadow:var(--aura); }
  .pq-proof p{ margin:.35em 0; }
  .pq-proof pre{ margin:.5em 0; padding:12px 14px; border-radius:10px; background:var(--code-bg); overflow-x:auto; }
  .pq-proof pre code{ background:none; padding:0; font-size:.92rem; white-space:pre; }
  .pq-yes{ color:var(--brand-600); font-weight:700; }
  .pq-not{ color:var(--muted); font-weight:700; }
  .pq-date{ color:var(--muted); font-size:.88rem; margin-top:-.2em; }
  .cta-box .cta{ border-radius:10px; }
</style>

<main class="container">
<article class="prose">
<h1>Post-Quantum Encryption at PragOptics: ML-KEM Hybrid TLS You Can Verify</h1>
<p class="pq-date">Measured and published December 7, 2026. Measured again December 11, 2026, with customer sites added.</p>

<p>Connections to <strong>pragoptics.com</strong>, to the <strong>PragOptics API at api.pragoptics.com</strong> and to <strong>customer sites PragOptics serves on their own domains</strong> are encrypted with <strong>TLS 1.3 using the hybrid post-quantum key exchange <code>X25519MLKEM768</code></strong>. It pairs classical X25519 with <strong>ML-KEM-768</strong>, the key-encapsulation mechanism NIST standardized in <strong>FIPS 203</strong>. Your data in transit to those addresses is protected against <strong>"harvest now, decrypt later"</strong>: traffic recorded today stays unreadable to a future quantum computer, as long as ML-KEM holds.</p>
<p>You do not have to take our word for it. One command shows it.</p>

<div class="pq-proof">
<p><strong>Verify it yourself</strong> (OpenSSL 3.5 or newer):</p>
<pre><code>openssl s_client -groups X25519MLKEM768 -connect api.pragoptics.com:443</code></pre>
<p>Look for <code>Negotiated TLS1.3 group: X25519MLKEM768</code>. Swap in <code>pragoptics.com:443</code> for the website.</p>
</div>

<h2>What we measured</h2>
<p>On December 7, 2026 we connected to each PragOptics address offering only <code>X25519MLKEM768</code>, with OpenSSL 3.5.5 and with Node.js 24 (OpenSSL 3.5.7). This is what each one did.</p>
<table>
<thead><tr><th>Address</th><th>What it serves</th><th>Key exchange offered only ML-KEM hybrid</th></tr></thead>
<tbody>
<tr><td><code>pragoptics.com</code>, <code>www.pragoptics.com</code></td><td>The website</td><td><span class="pq-yes">X25519MLKEM768</span>, TLS 1.3</td></tr>
<tr><td><code>api.pragoptics.com</code></td><td>The PragOptics API</td><td><span class="pq-yes">X25519MLKEM768</span>, TLS 1.3</td></tr>
<tr><td><code>studio.pragoptics.com</code></td><td>Studio</td><td><span class="pq-not">Not yet:</span> it completes on classical X25519</td></tr>
<tr><td><code>shadyease.com</code>, <code>www.shadyease.com</code></td><td>A customer site PragOptics serves on its own domain</td><td><span class="pq-yes">X25519MLKEM768</span>, TLS 1.3 (December 11)</td></tr>
<tr><td>A site's storage address, such as <code>&lt;account&gt;.z19.web.core.windows.net</code></td><td>A site before it has its own domain</td><td><span class="pq-not">Not yet:</span> classical key exchange on TLS 1.3 (December 11)</td></tr>
</tbody>
</table>
<p>On December 11, 2026 we measured again with OpenSSL 3.5.5, adding the addresses customer sites are served at; the rows for the website, the API and Studio did not change. A browser or client that offers the hybrid exchange gets it automatically on the website, the API and customer sites on their own domains. One that does not offer it negotiates a classical key exchange, as it always has. The certificates that prove these servers' identity are RSA 2048 with RSA-PSS signatures.</p>

<h2>What "harvest now, decrypt later" means</h2>
<p>An attacker does not need a quantum computer today to threaten today's traffic. They can record encrypted sessions now and keep them. If a large quantum computer later breaks the classical key exchange (X25519, or the elliptic curves and RSA used before it), every recorded session whose key came from that exchange can be opened. That is why the key exchange is the part that has to change first: it decides whether recorded traffic stays secret in the future.</p>
<p>ML-KEM is designed so that a quantum computer gives no shortcut to the shared key. Sessions keyed with it today stay protected later.</p>

<h2>Why a hybrid key exchange</h2>
<p>In <code>X25519MLKEM768</code> the client and server run two exchanges at once, X25519 and ML-KEM-768, and derive the session key from both. An attacker has to break both:</p>
<ul>
<li>A quantum computer that breaks X25519 still faces ML-KEM.</li>
<li>A weakness found later in ML-KEM, the newer of the two, still leaves X25519 standing.</li>
</ul>
<p>This is the same construction the major browsers and content networks deploy, registered for TLS under the code point <code>0x11EC</code>.</p>

<h2>What it protects, and what it does not</h2>
<ul>
<li><strong>Protected:</strong> the confidentiality of data in transit between you and pragoptics.com or api.pragoptics.com, including recorded traffic decrypted in the future.</li>
<li><strong>Classical today:</strong> server identity. Certificates are RSA, as on nearly all of the public web. A signature is checked at the moment you connect, so a future quantum computer cannot reach back into recorded sessions through it.</li>
<li><strong>Not on it yet:</strong> Studio at studio.pragoptics.com, which negotiates classical X25519. The table changes when its host offers the hybrid exchange. A site's storage address, before the site has its own domain, also negotiates classical key exchange.</li>
<li><strong>A separate subject:</strong> data at rest. This page is about data in transit only.</li>
</ul>
<p>We say exactly what was measured. We do not call anything quantum-proof, and we do not claim a compliance status this page has not shown.</p>

<h2>How to check it yourself</h2>
<ol>
<li>Install OpenSSL 3.5 or newer. 3.5 is the first release that speaks ML-KEM.</li>
<li>Run <code>openssl s_client -groups X25519MLKEM768 -connect api.pragoptics.com:443</code>, or the same with <code>pragoptics.com:443</code>.</li>
<li>Read the line <code>Negotiated TLS1.3 group:</code>. It says <code>X25519MLKEM768</code>. A server without ML-KEM refuses the handshake instead.</li>
</ol>
<p>In a browser that supports the hybrid exchange, the security details in its developer tools list the connection's key exchange as <code>X25519MLKEM768</code> on these addresses.</p>

<h2>Frequently asked questions</h2>
<section class="faq">
<h3>Does PragOptics use post-quantum encryption?</h3>
<p>Yes, for data in transit to pragoptics.com, to the PragOptics API at api.pragoptics.com and to customer sites PragOptics serves on their own domains (measured on shadyease.com, December 11, 2026). They negotiate TLS 1.3 with the hybrid key exchange X25519MLKEM768, which combines classical X25519 with NIST's ML-KEM-768, whenever the connecting browser or client offers it. Studio at studio.pragoptics.com, and a site's storage address before it has its own domain, negotiate classical key exchange today.</p>
<h3>What is ML-KEM?</h3>
<p>ML-KEM is the post-quantum key-encapsulation mechanism NIST standardized in FIPS 203 in August 2024, derived from CRYSTALS-Kyber. Two parties use it to agree on a secret key in a way that is designed to resist attack by large quantum computers. ML-KEM-768 is the middle of its three security levels.</p>
<h3>What does harvest now, decrypt later mean?</h3>
<p>It is the practice of recording encrypted traffic today in order to decrypt it years from now, once a quantum computer can break the classical key exchange that protected it. Traffic protected by an ML-KEM hybrid key exchange stays unreadable even then, as long as ML-KEM itself holds.</p>
<h3>Why use a hybrid key exchange instead of ML-KEM alone?</h3>
<p>In X25519MLKEM768 the session key is derived from both an X25519 exchange and an ML-KEM-768 exchange, so an attacker has to break both. A weakness found later in the newer ML-KEM alone, or a quantum computer that breaks X25519 alone, does not expose the traffic.</p>
<h3>How can I verify that a connection is post-quantum?</h3>
<p>Run <code>openssl s_client -groups X25519MLKEM768 -connect api.pragoptics.com:443</code> with OpenSSL 3.5 or newer and look for the line <code>Negotiated TLS1.3 group: X25519MLKEM768</code>. The same command against pragoptics.com gives the same result.</p>
<h3>Does this make my data safe from quantum computers?</h3>
<p>It protects data in transit on the addresses above, which is where harvest now, decrypt later applies. The certificates that prove those servers' identity are classical RSA, as on nearly all of the public web, and data stored at rest is a separate subject this page does not cover. We state what was measured and do not call anything quantum-proof.</p>
<h3>Does post-quantum TLS slow the connection down?</h3>
<p>Barely. ML-KEM-768 adds about 1.1 KB to the first message in each direction of the TLS handshake. The data itself is still encrypted with AES-GCM exactly as before, and nothing else about the connection changes.</p>
</section>

<h2>Read more</h2>
<ul>
<li><a href="https://pragoptics.com/post-quantum/">This article as its own page</a></li>
<li><a href="https://csrc.nist.gov/pubs/fips/203/final" rel="noopener">NIST FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism Standard</a></li>
</ul>
</article>
<aside class="cta-box">
  <h2>Build on PragOptics</h2>
  <p>Published hardware you can buy assembled or build free, a production Studio, and one API, from a platform that tells you exactly what it measured.</p>
  <a class="cta" href="/">Explore PragOptics</a>
</aside>
</main>
