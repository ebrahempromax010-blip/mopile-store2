import { executeGivyTool } from './tool_router';
import type {
  ChatTurnContent,
  ComplexityLevel,
  ConfigurableModelId,
  GivyThinkingLevel,
  IntentClassificationResult,
  ReasoningMode,
  ReasoningPlanResult,
  RetrievedKnowledgeBundle,
  SanitizedRequestContext,
  ToolExecutionRecord,
} from './types';

export function selectThinkingLevel(params: {
  mode: ReasoningMode;
  complexity: ComplexityLevel;
  model: ConfigurableModelId;
  informationCompleteness?: IntentClassificationResult['informationCompleteness'];
  primaryIntent?: IntentClassificationResult['primaryIntent'];
}): GivyThinkingLevel {
  switch (params.mode) {
    case 'fast':
      return 'LOW';
    case 'balanced':
      return 'MEDIUM';
    case 'deep':
      return 'HIGH';
    case 'maximum':
      return 'HIGH';
    case 'auto':
    default: {
      const isAmbiguousOrComplex =
        params.complexity === 'complex_multi_step' ||
        params.informationCompleteness === 'ambiguous' ||
        params.primaryIntent === 'multi_meaning_clarification' ||
        params.primaryIntent === 'phone_comparison';
      if (isAmbiguousOrComplex) return 'HIGH';
      if (params.complexity === 'moderate') return 'MEDIUM';
      return 'LOW';
    }
  }
}

export interface ReasoningEngine {
  executeReasoningAndTools(params: {
    model: ConfigurableModelId;
    context: SanitizedRequestContext;
    intent: IntentClassificationResult;
    knowledge: RetrievedKnowledgeBundle;
    baseContents: ChatTurnContent[];
  }): Promise<ReasoningPlanResult>;
}

export function createReasoningEngine(): ReasoningEngine {
  return {
    async executeReasoningAndTools({
      model,
      context,
      intent,
      knowledge,
      baseContents,
    }) {
      const thinkingLevel = selectThinkingLevel({
        mode: context.reasoningMode,
        complexity: intent.complexity,
        model,
        informationCompleteness: intent.informationCompleteness,
        primaryIntent: intent.primaryIntent,
      });

      const subSteps =
        intent.subTasks.length > 0
          ? intent.subTasks
          : [intent.semanticSummary || 'Process storefront chat message'];

      const toolsUsed: ToolExecutionRecord[] = [];
      const uncertaintySignals: string[] =
        intent.isStoreRelated && !context.imageAttachment?.base64 ? [...knowledge.knowledgeGaps] : [];

      for (const toolName of intent.recommendedTools.slice(0, 2)) {
        const outcome = await executeGivyTool(toolName, {}, context);
        toolsUsed.push(outcome.record);
        if (outcome.record.uncertaintyFlag) {
          uncertaintySignals.push(outcome.record.uncertaintyFlag);
        }
      }

      const dedupedUncertainty = Array.from(new Set(uncertaintySignals)).slice(0, 4);
      const confidenceLevel: ReasoningPlanResult['confidenceLevel'] =
        dedupedUncertainty.length === 0
          ? 'high'
          : toolsUsed.some((t) => t.foundMatch)
            ? 'medium'
            : 'low';

      return {
        thinkingLevel,
        subSteps,
        toolRoundsExecuted: toolsUsed.length > 0 ? 1 : 0,
        toolsUsed,
        toolConversationContents: baseContents,
        draftAnalysisNotes: 'Standalone local storefront reasoning pass.',
        priceReferences: knowledge.priceReferences,
        groundingSources: [],
        uncertaintySignals: dedupedUncertainty,
        confidenceLevel,
      };
    },
  };
}
