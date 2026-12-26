import { store } from '../../repositories/store';
import { dispatchState } from '../dispatch/engine';
import { mcpAuditLogs } from '../mcp/registry';

class MetricsCollector {
  private httpRequestsTotal = 0;
  private httpErrorsTotal = 0;
  private httpLatencyMsSum = 0;
  private httpLatencyLe100 = 0;
  private httpLatencyLe500 = 0;
  private httpLatencyLe2000 = 0;

  public recordHttp(statusCode: number, durationMs: number): void {
    this.httpRequestsTotal += 1;
    if (statusCode >= 500) {
      this.httpErrorsTotal += 1;
    }
    this.httpLatencyMsSum += durationMs;
    if (durationMs <= 100) this.httpLatencyLe100 += 1;
    if (durationMs <= 500) this.httpLatencyLe500 += 1;
    if (durationMs <= 2000) this.httpLatencyLe2000 += 1;
  }

  public renderPrometheusText(): string {
    const aiTotal = store.aiAuditLogs.length;
    const aiFallbacks = store.aiAuditLogs.filter((l) => l.outcome === 'fallback').length;
    const aiTokens = store.aiAuditLogs.reduce((sum, l) => sum + l.tokenEstimate, 0);
    const aiLatencySum = store.aiAuditLogs.reduce((sum, l) => sum + l.latencyMs, 0);

    const mcpSuccess = mcpAuditLogs.filter((l) => l.outcome === 'SUCCESS').length;
    const mcpDenied = mcpAuditLogs.filter((l) => l.outcome === 'DENIED').length;
    const failedQueueDepth = dispatchState.failedJobs.filter(
      (j) => j.status === 'PENDING_RETRY'
    ).length;

    return [
      '# HELP routesphere_http_requests_total Total HTTP requests handled by API',
      '# TYPE routesphere_http_requests_total counter',
      `routesphere_http_requests_total ${this.httpRequestsTotal}`,
      '# HELP routesphere_http_errors_total Total 5xx HTTP errors',
      '# TYPE routesphere_http_errors_total counter',
      `routesphere_http_errors_total ${this.httpErrorsTotal}`,
      '# HELP routesphere_http_request_duration_ms_bucket HTTP request latency buckets in ms',
      '# TYPE routesphere_http_request_duration_ms_bucket histogram',
      `routesphere_http_request_duration_ms_bucket{le="100"} ${this.httpLatencyLe100}`,
      `routesphere_http_request_duration_ms_bucket{le="500"} ${this.httpLatencyLe500}`,
      `routesphere_http_request_duration_ms_bucket{le="2000"} ${this.httpLatencyLe2000}`,
      `routesphere_http_request_duration_ms_bucket{le="+Inf"} ${this.httpRequestsTotal}`,
      `routesphere_http_request_duration_ms_sum ${this.httpLatencyMsSum}`,
      `routesphere_http_request_duration_ms_count ${this.httpRequestsTotal}`,
      '# HELP routesphere_ai_requests_total Total AI assist requests',
      '# TYPE routesphere_ai_requests_total counter',
      `routesphere_ai_requests_total ${aiTotal}`,
      '# HELP routesphere_ai_fallbacks_total Total AI provider fallbacks',
      '# TYPE routesphere_ai_fallbacks_total counter',
      `routesphere_ai_fallbacks_total ${aiFallbacks}`,
      '# HELP routesphere_ai_tokens_total Estimated AI tokens consumed',
      '# TYPE routesphere_ai_tokens_total counter',
      `routesphere_ai_tokens_total ${aiTokens}`,
      '# HELP routesphere_ai_latency_ms_sum Cumulative AI latency in ms',
      '# TYPE routesphere_ai_latency_ms_sum counter',
      `routesphere_ai_latency_ms_sum ${aiLatencySum}`,
      '# HELP routesphere_mcp_tool_calls_total MCP tool call outcomes',
      '# TYPE routesphere_mcp_tool_calls_total counter',
      `routesphere_mcp_tool_calls_total{outcome="SUCCESS"} ${mcpSuccess}`,
      `routesphere_mcp_tool_calls_total{outcome="DENIED"} ${mcpDenied}`,
      '# HELP routesphere_dispatch_failed_jobs_depth Pending failed jobs in DLQ',
      '# TYPE routesphere_dispatch_failed_jobs_depth gauge',
      `routesphere_dispatch_failed_jobs_depth ${failedQueueDepth}`,
      '',
    ].join('\n');
  }
}

export const metricsCollector = new MetricsCollector();
