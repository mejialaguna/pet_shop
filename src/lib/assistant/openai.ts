import 'server-only';

import type { Facts } from './agent';
import { AssistantUnavailable, maxOutputTokens, modelPrices, report, tokenCost, unavailable } from './budget';
import { pawAgent } from './definition';
import type { Message } from './history';
import type { Draft } from './intent';
import type { ToolDefinition, ToolRequest } from './tools';

export const useOpenAI = process.env.PAW_ASSISTANT_MODE === 'openai';
const model = process.env.OPENAI_MODEL || 'gpt-6-luna';
const prices = modelPrices(model, process.env);
export const modelLabel = model === 'gpt-6-luna' ? 'GPT-6 Luna' : 'OpenAI';

// The administrator sees the reason in the server log. The visitor sees only the short message.
function fail(reason: string): never {
  report('unavailable, ' + reason);
  throw new AssistantUnavailable(unavailable);
}

// charge receives the cost of each call, including calls that ended without an answer.
export function openAI(charge: (cost: number) => void) {
  async function respond(request: object, timeout: number) {
    if (!process.env.OPENAI_API_KEY) fail('OPENAI_API_KEY is not set');
    if (!prices) fail('set OPENAI_INPUT_PRICE and OPENAI_OUTPUT_PRICE for ' + model);
    const body = JSON.stringify({ model, store: false, max_output_tokens: maxOutputTokens, ...request });
    let response: Response;
    let result;
    try {
      response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeout),
        headers: {
          Authorization: 'Bearer ' + process.env.OPENAI_API_KEY,
          'Content-Type': 'application/json',
        },
        body,
      });
      result = await response.json().catch((error) => {
        if (response.ok) throw error;
      });
    } catch (error) {
      // OpenAI may still bill a request that timed out here, so count a high estimate.
      charge(tokenCost(prices, body.length / 3, maxOutputTokens));
      fail(error instanceof Error ? error.name : 'request failed');
    }
    if (!response.ok) fail('HTTP ' + response.status + ' ' + (result?.error?.code ?? ''));
    charge(
      tokenCost(
        prices,
        result.usage?.input_tokens ?? body.length / 3,
        result.usage?.output_tokens ?? maxOutputTokens
      )
    );
    if (result.status !== 'completed') fail('response ' + result.status);
    return result.output ?? [];
  }

  // Choosing a tool sends the newest message and the earlier messages of the open chat, never other chats.
  async function interpret(
    message: string,
    tools: ToolDefinition[],
    missing?: keyof Draft,
    history: Message[] = []
  ): Promise<ToolRequest> {
    const output = await respond(
      {
        input: [...history, { role: 'user', content: message }],
        instructions: pawAgent.instructions + ' ' + pawAgent.checkInContext(missing),
        tools: tools.map((definition) => ({ type: 'function', ...definition })),
        tool_choice: 'required',
        parallel_tool_calls: false,
      },
      12000
    );
    const calls = output.filter((item: { type: string }) => item.type === 'function_call');
    if (calls.length !== 1) fail('no single tool call');
    try {
      return { name: calls[0].name, args: JSON.parse(calls[0].arguments) };
    } catch {
      return fail('unreadable tool call');
    }
  }

  // Wording an answer sends the matched pets’ names, owners, ages, visit status and care notes.
  // This call has no tools, so text in a care note cannot trigger a change.
  async function compose(question: string, facts: Facts, history: Message[] = []): Promise<string> {
    const output = await respond(
      {
        input: [...history, { role: 'user', content: JSON.stringify({ question, ...facts }) }],
        instructions: pawAgent.answerInstructions,
      },
      10000
    );
    return output
      .filter((item: { type: string }) => item.type === 'message')
      .flatMap((item: { content: { type: string; text?: string }[] }) => item.content)
      .map((part: { type: string; text?: string }) => (part.type === 'output_text' ? part.text : ''))
      .join('');
  }

  return { interpret, compose };
}
