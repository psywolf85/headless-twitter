import React from 'react';

function App() {
  return (
    <div className="min-h-screen bg-black text-gray-100 font-sans selection:bg-twitter selection:text-white">
      {/* Navigation */}
      <nav className="border-b border-gray-800 backdrop-blur-md bg-black/50 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="text-2xl font-black bg-gradient-to-r from-twitter to-cyan-400 bg-clip-text text-transparent">
              headless-twitter
            </span>
          </div>
          <div className="flex items-center space-x-6">
            <a href="https://github.com/om-ashish-soni/headless-twitter" className="text-gray-400 hover:text-white transition-colors">
              GitHub
            </a>
            <a href="#quickstart" className="bg-white text-black px-4 py-2 rounded-full font-bold hover:bg-gray-200 transition-all text-sm">
              Get Started
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="py-24 px-4 text-center max-w-5xl mx-auto">
        <div className="inline-block px-4 py-1.5 mb-6 text-sm font-bold tracking-widest uppercase bg-twitter/10 text-twitter rounded-full border border-twitter/20">
          v2.0.0 Now Live
        </div>
        <h1 className="text-6xl md:text-8xl font-black mb-8 tracking-tighter leading-none">
          The <span className="text-twitter">Pure Signal</span> <br className="hidden md:block" /> Twitter Client.
        </h1>
        <p className="text-xl md:text-2xl text-gray-400 mb-12 leading-relaxed max-w-3xl mx-auto">
          Zero API keys. Zero mutations. Zero DOM scraping. 
          The architecturally secure way to read Twitter directly from your terminal.
        </p>
        
        <div className="flex flex-col md:flex-row items-center justify-center gap-4 mb-16">
          <div className="w-full md:w-auto bg-gray-900 border border-gray-800 rounded-xl p-4 text-left font-mono relative group overflow-hidden">
            <span className="text-twitter mr-2">$</span>
            <span className="text-white">npm install -g headless-twitter</span>
          </div>
          <a href="#quickstart" className="w-full md:w-auto bg-white text-black px-8 py-4 rounded-xl font-black hover:bg-gray-200 transition-all text-lg shadow-xl shadow-twitter/10">
            Start Reading
          </a>
        </div>
      </header>

      {/* Comparison Section */}
      <section className="py-24 px-4 max-w-6xl mx-auto overflow-x-auto">
        <h2 className="text-3xl font-black mb-12 text-center uppercase tracking-widest italic">The Modern Alternative</h2>
        <table className="w-full text-left border-collapse bg-gray-950 rounded-2xl overflow-hidden border border-gray-900">
          <thead>
            <tr className="bg-gray-900">
              <th className="p-6 font-black uppercase text-xs tracking-widest text-gray-400">Feature</th>
              <th className="p-6 font-black uppercase text-xs tracking-widest text-gray-400">Official API</th>
              <th className="p-6 font-black uppercase text-xs tracking-widest text-twitter">headless-twitter</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-900">
            <TableRow label="Cost" val1="$100+/mo" val2="Free" />
            <TableRow label="API Keys" val1="Required" val2="None" />
            <TableRow label="Setup Time" val1="30min+" val2="30 Seconds" />
            <TableRow label="Auth" val1="OAuth dance" val2="Uses your Chrome" />
            <TableRow label="Data Source" val1="REST v2" val2="GraphQL (Intercept)" />
            <TableRow label="Mutations" val1="Read + Write" val2="Read-Only (Enforced)" highlight />
          </tbody>
        </table>
      </section>

      {/* Features Grid */}
      <section className="py-24 px-4 bg-gray-950 border-y border-gray-900">
        <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-12">
          <FeatureCard 
            icon={<svg className="w-8 h-8 text-twitter" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>}
            title="Zero API Keys"
            description="No registration. No developer accounts. Uses your existing Chrome login session via CDP."
          />
          <FeatureCard 
            icon={<svg className="w-8 h-8 text-twitter" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>}
            title="GraphQL Intercept"
            description="Intercepts raw JSON responses directly. No fragile DOM scraping. Stable data that won't break on UI changes."
          />
          <FeatureCard 
            icon={<svg className="w-8 h-8 text-twitter" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>}
            title="Strict Read-Only"
            description="3-layer security blocks all POST/PUT requests. Architecturally incapable of liking, retweeting, or posting."
          />
        </div>
      </section>

      {/* Commands Showcase */}
      <section className="py-24 px-4 max-w-6xl mx-auto" id="quickstart">
        <h2 className="text-4xl font-black mb-16 text-center tracking-tight italic uppercase">The CLI Powerhouse</h2>
        
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          <div className="space-y-6">
            <CommandItem 
              cmd="headless-twitter twitter timeline '' 20" 
              label="Your Feed" 
              desc="Read your home timeline with perfect clarity." 
            />
            <CommandItem 
              cmd='headless-twitter twitter search "Open Source" 10' 
              label="Global Search" 
              desc="Find any topic instantly without rate limits." 
            />
            <CommandItem 
              cmd='headless-twitter twitter user "@sama" 5' 
              label="User Audit" 
              desc="Monitor specific accounts with engagement stats." 
            />
            <CommandItem 
              cmd="headless-twitter --json" 
              label="Agent Ready" 
              desc="Pipe raw JSON into AI agents like Claude or Gemini." 
            />
          </div>

          <div className="bg-gray-900 rounded-2xl border border-gray-800 shadow-2xl overflow-hidden font-mono text-sm leading-relaxed">
            <div className="bg-gray-800 px-4 py-2 flex items-center space-x-2 border-b border-gray-700">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
              <div className="w-3 h-3 rounded-full bg-green-500"></div>
              <span className="ml-4 text-gray-400 text-xs">headless-twitter --search "AI"</span>
            </div>
            <div className="p-6 overflow-x-auto">
              <div className="text-twitter mb-2">════════════════════════════════════════════════════════════════════</div>
              <div className="text-white mb-4">  🔍 Search: "AI"</div>
              <div className="text-twitter mb-4">════════════════════════════════════════════════════════════════════</div>
              
              <div className="mb-6">
                <div className="text-twitter mb-1">[1] @karpathy</div>
                <div className="text-gray-400 mb-2">  The scaling laws of intelligence are holding up better than anyone predicted. The next 12 months will be wild.</div>
                <div className="text-gray-500 text-xs">  📍 https://x.com/i/web/status/2042683393247449148</div>
                <div className="text-gray-500 text-xs">  ❤️  25,412 | 🔄 2,103 | 💬 841</div>
              </div>

              <div className="border-t border-gray-800 pt-4">
                <div className="text-twitter mb-1">[2] @sama</div>
                <div className="text-gray-400 mb-2">  Excited to announce our new reasoning models. They are a fundamental shift in how AI thinks.</div>
                <div className="text-gray-500 text-xs">  📍 https://x.com/i/web/status/2042671370186973589</div>
                <div className="text-gray-500 text-xs">  ❤️  42,658 | 🔄 8,632 | 💬 1,490</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-24 px-4 bg-gray-950 border-t border-gray-900">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-black mb-12 text-center uppercase tracking-widest italic">Common Questions</h2>
          <div className="space-y-8">
            <FAQItem 
              q="Is this safe for my account?" 
              a="Absolutely. We use a 3-layer security model: we block all POST/PUT requests at the network level, freeze all DOM interaction events, and have zero mutation code in our source. It's read-only by design, not just by promise."
            />
            <FAQItem 
              q="Does it download a browser?" 
              a="No. It uses puppeteer-core to connect to your existing Google Chrome. It leverages your real login session, making it look like a regular user browsing the site."
            />
            <FAQItem 
              q="Can I use it with AI Agents?" 
              a="Yes! Use the --json flag to get raw data. It's specifically designed to be piped into LLMs or automation scripts. We even include a SKILL.md for direct agent integration."
            />
          </div>
        </div>
      </section>

      {/* CTA Footer */}
      <section className="py-32 px-4 text-center">
        <h2 className="text-5xl md:text-6xl font-black mb-8 tracking-tighter">Ready to reclaim your feed?</h2>
        <a href="https://github.com/om-ashish-soni/headless-twitter" className="inline-block bg-twitter text-white px-10 py-5 rounded-2xl font-black text-xl hover:scale-105 transition-all shadow-2xl shadow-twitter/20">
          Fork on GitHub
        </a>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-gray-900 text-center bg-black">
        <p className="text-gray-500 mb-4">© 2026 • Made by <a href="https://github.com/om-ashish-soni" className="text-gray-300 hover:text-white underline">Om Ashish Soni</a></p>
        <div className="flex justify-center space-x-6 text-gray-600 text-xs tracking-widest uppercase">
          <span>MIT License</span>
          <span>•</span>
          <span>Zero Tracking</span>
          <span>•</span>
          <span>Pure Signal</span>
        </div>
      </footer>
    </div>
  );
}

function TableRow({ label, val1, val2, highlight }) {
  return (
    <tr>
      <td className="p-6 font-bold text-gray-500">{label}</td>
      <td className="p-6 text-gray-400">{val1}</td>
      <td className={`p-6 font-bold ${highlight ? 'text-twitter' : 'text-white'}`}>{val2}</td>
    </tr>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="p-8 rounded-2xl bg-black border border-gray-900 hover:border-twitter/30 transition-all hover:translate-y-[-4px] group">
      <div className="mb-6 transform group-hover:scale-110 transition-transform">{icon}</div>
      <h3 className="text-xl font-bold mb-4">{title}</h3>
      <p className="text-gray-500 leading-relaxed">{description}</p>
    </div>
  );
}

function CommandItem({ cmd, label, desc }) {
  return (
    <div className="group cursor-default">
      <div className="flex items-center space-x-4 mb-1">
        <span className="text-twitter font-black uppercase text-xs tracking-widest">{label}</span>
        <div className="h-px flex-1 bg-gray-900"></div>
      </div>
      <div className="bg-gray-950 border border-gray-900 rounded-lg p-3 font-mono text-sm text-gray-300 mb-2 group-hover:border-twitter/50 transition-colors">
        {cmd}
      </div>
      <p className="text-gray-500 text-sm">{desc}</p>
    </div>
  );
}

function FAQItem({ q, a }) {
  return (
    <div className="border-b border-gray-900 pb-8">
      <h3 className="text-xl font-bold mb-4 text-white">Q: {q}</h3>
      <p className="text-gray-400 leading-relaxed">{a}</p>
    </div>
  );
}

export default App;
