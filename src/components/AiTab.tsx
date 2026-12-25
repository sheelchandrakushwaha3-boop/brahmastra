import {useState} from 'react';
import {Send, Bot, AlertCircle} from 'lucide-react';
import {apiRequest} from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

const SUGGESTIONS = [
  'How to size position with a 2% stop loss in NIFTY?',
  'Compare HDFC Bank vs ICICI Bank valuation metrics',
  'What does rising India VIX signal for option buyers?',
  'Explain RSI divergence for swing equity setups',
];

export function AiTab() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask any question on NSE/BSE equities, NIFTY & BankNifty F&O, technical scanners, mutual funds, or risk sizing.\n• Replies are concise and bullet-focused\n• Uses ₹ for Indian market examples\nEducational note: Not SEBI-registered investment advice. Always maintain a stop loss.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const ask = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await apiRequest<{answer: string}>('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify({question: q}),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: data.answer,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Unable to reach the assistant right now. Please try again.',
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#0F3D8A]" />
          Brahmastra AI
        </h2>
        <p className="text-sm text-[#64748B] mt-0.5">
          Concise Indian equity market explanations, technical concepts, and risk math.
        </p>
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => ask(s)}
            disabled={loading}
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#155EEF]/50 text-xs font-medium text-[#0F172A] whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-3 min-h-[340px] max-h-[58vh] overflow-y-auto">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                m.role === 'user'
                  ? 'bg-[#0F3D8A] text-white'
                  : m.error
                    ? 'bg-[#E11D48]/10 text-[#BE123C] border border-[#E11D48]/25'
                    : 'bg-[#F4F6FA] text-[#0F172A] border border-[#E2E8F0]'
              }`}
            >
              {m.error && <AlertCircle className="w-4 h-4 inline mr-1.5 -mt-0.5" />}
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#F4F6FA] border border-[#E2E8F0] rounded-2xl px-4 py-3 text-sm text-[#64748B]">
              Analyzing market context…
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about NIFTY, BankNifty, RSI, F&O, or mutual funds…"
          className="flex-1 min-h-[48px] px-4 rounded-2xl bg-white border border-[#E2E8F0] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#155EEF]/30 focus:border-[#155EEF]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question"
          className="min-h-[48px] min-w-[48px] px-4 rounded-2xl bg-[#155EEF] hover:bg-[#1049BE] disabled:opacity-45 text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      <p className="text-xs text-[#64748B] text-center">
        Educational market analysis only. Always maintain your stop loss and size risk responsibly.
      </p>
    </div>
  );
}
