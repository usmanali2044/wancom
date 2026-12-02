import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export type ComplaintAnalysis = {
  sentimentAnalysisStatus: 'analyzed' | 'unavailable';
  sentimentLabel?: string;
  sentimentConfidence?: number;
  sentimentPriority?: string;
  sentimentCertainty?: string;
  sentimentUncertain?: boolean;
  sentimentTopic?: string;
  sentimentTopicConfidence?: number;
  sentimentModelVersion?: string;
  sentimentProbabilities?: object;
  sentimentAnalyzedAt?: Date;
};

@Injectable()
export class SentimentService {
  private readonly logger = new Logger(SentimentService.name);

  constructor(private readonly config: ConfigService) {}

  async analyze(text: string): Promise<ComplaintAnalysis> {
    const baseURL = this.config.get<string>('SENTIMENT_SERVICE_URL') || 'http://127.0.0.1:8000';
    const secret = this.config.get<string>('SENTIMENT_SERVICE_SECRET') || this.config.get<string>('INTERNAL_SERVICE_SECRET');
    try {
      const { data } = await axios.post(`${baseURL}/predict`, { text }, {
        timeout: 10000,
        headers: secret ? { 'x-service-secret': secret } : undefined,
      });
      const labels = ['negative', 'neutral', 'positive'];
      const priorities = ['HIGH', 'NORMAL', 'LOW'];
      const certainties = ['high', 'medium', 'low'];
      const topics = ['billing', 'slow_speed', 'outage', 'technician', 'package', 'support', 'other'];
      if (!labels.includes(data?.label) || !priorities.includes(data?.priority) || !topics.includes(data?.topic)) {
        throw new Error('Sentiment service returned an invalid response');
      }
      return {
        sentimentAnalysisStatus: 'analyzed',
        sentimentLabel: data.label,
        sentimentConfidence: this.probability(data.confidence),
        sentimentPriority: data.priority,
        sentimentCertainty: certainties.includes(data.certainty) ? data.certainty : 'low',
        sentimentUncertain: Boolean(data.uncertain),
        sentimentTopic: data.topic,
        sentimentTopicConfidence: this.probability(data.topic_confidence),
        sentimentModelVersion: String(data.model_version || 'unknown').slice(0, 100),
        sentimentProbabilities: data.probs && typeof data.probs === 'object' ? data.probs : undefined,
        sentimentAnalyzedAt: new Date(),
      };
    } catch (error: any) {
      this.logger.warn(`Complaint sentiment unavailable: ${error?.message || 'unknown error'}`);
      return { sentimentAnalysisStatus: 'unavailable' };
    }
  }

  private probability(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
  }
}
