'use server';

/**
 * @fileOverview Order ID validation flow using AI.
 *
 * - validateOrderId - A function that validates an order ID using AI.
 * - ValidateOrderIdInput - The input type for the validateOrderId function.
 * - ValidateOrderIdOutput - The return type for the validateOrderId function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ValidateOrderIdInputSchema = z.object({
  orderId: z.string().describe('The order ID to validate.'),
});
export type ValidateOrderIdInput = z.infer<typeof ValidateOrderIdInputSchema>;

const ValidateOrderIdOutputSchema = z.object({
  isValid: z.boolean().describe('Whether the order ID is valid.'),
  reason: z.string().optional().describe('The reason why the order ID is invalid, if applicable.'),
});
export type ValidateOrderIdOutput = z.infer<typeof ValidateOrderIdOutputSchema>;

export async function validateOrderId(input: ValidateOrderIdInput): Promise<ValidateOrderIdOutput> {
  return validateOrderIdFlow(input);
}

const validateOrderIdPrompt = ai.definePrompt({
  name: 'validateOrderIdPrompt',
  input: {schema: ValidateOrderIdInputSchema},
  output: {schema: ValidateOrderIdOutputSchema},
  prompt: `You are an expert order ID validator.

You will be given an order ID and must determine if it is valid based on its format and structure.

If the order ID is valid, return \"isValid\": true.

If the order ID is invalid, return \"isValid\": false and provide a reason in the \"reason\" field.

Order ID: {{{orderId}}}`,
});

const validateOrderIdFlow = ai.defineFlow(
  {
    name: 'validateOrderIdFlow',
    inputSchema: ValidateOrderIdInputSchema,
    outputSchema: ValidateOrderIdOutputSchema,
  },
  async input => {
    const {output} = await validateOrderIdPrompt(input);
    return output!;
  }
);
