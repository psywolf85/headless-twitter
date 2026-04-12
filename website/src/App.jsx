import React from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Features from './components/Features';
import Comparison from './components/Comparison';
import TerminalShowcase from './components/TerminalShowcase';
import HowItWorks from './components/HowItWorks';
import Architecture from './components/Architecture';
import CTA from './components/CTA';
import Footer from './components/Footer';

export default function App() {
  return (
    <div className="min-h-screen bg-[#030303] text-gray-100 font-sans overflow-x-hidden noise-bg">
      <Navbar />
      <Hero />
      <Features />
      <Comparison />
      <TerminalShowcase />
      <HowItWorks />
      <Architecture />
      <CTA />
      <Footer />
    </div>
  );
}
