import io
import json
import os
import unittest
from contextlib import redirect_stderr, redirect_stdout
from unittest.mock import patch

import httpx

from backend.live_stock_review import main


KEY = "sk-fixture-only-for-test"
PROPOSAL = {"records": [], "cited_records": [], "question": None}


def response(arm, body):
    context = json.loads(body["input"][1]["content"])
    proposal = {**PROPOSAL, "cited_records": [r["ref"] for r in context["records"]]}
    message = {"id": "msg_1", "type": "message", "role": "assistant", "status": "completed",
               "content": [{"type": "output_text", "annotations": [], "text": json.dumps(proposal)}]}
    return {"id": "resp_" + arm, "object": "response", "created_at": 1,
            "model": "actual-snapshot", "status": "completed", "output": [message],
            "usage": {"input_tokens": 81 if arm == "control" else 99, "output_tokens": 17,
                      "total_tokens": 98 if arm == "control" else 116}}


def invoke(handler, model="selected-model"):
    out, err = io.StringIO(), io.StringIO()
    with (patch.dict(os.environ, {"OPENAI_API_KEY": KEY}),
          httpx.Client(transport=httpx.MockTransport(handler)) as http,
          redirect_stdout(out), redirect_stderr(err)):
        code = main(["--model", model], http_client=http)
    return code, out.getvalue(), err.getvalue()


class LiveStockReviewTests(unittest.TestCase):
    def test_short_gpt_5_mini_reviews_budget_for_the_json_answer(self):
        def reply(request):
            body = json.loads(request.content)
            self.assertEqual(body.get("reasoning"), {"effort": "minimal"})
            self.assertEqual(body["max_output_tokens"], 1024)
            return httpx.Response(200, json=response("fixture", body))

        code, _, err = invoke(reply, "gpt-5-mini")
        self.assertEqual((code, err), (0, ""))

    def test_two_matched_requests_report_actual_usage_and_simulated_profit_separately(self):
        requests = []

        def reply(request):
            self.assertEqual(request.url, "https://api.openai.com/v1/responses")
            self.assertEqual(request.headers["Authorization"], "Bearer " + KEY)
            body = json.loads(request.content)
            requests.append(body)
            arm = ["control", "context"][len(requests) - 1]
            return httpx.Response(200, json=response(arm, body))

        code, out, err = invoke(reply)
        self.assertEqual((code, err), (0, ""))
        self.assertEqual(len(requests), 2)
        self.assertEqual([r["model"] for r in requests], ["selected-model"] * 2)
        self.assertEqual(requests[0]["input"][0], requests[1]["input"][0])
        self.assertTrue(all(0 < r["max_output_tokens"] <= 1024 and not r["store"] for r in requests))
        control, context = [json.loads(r["input"][1]["content"]) for r in requests]
        self.assertEqual(control.pop("records"), [])
        self.assertEqual([r["kind"] for r in context.pop("records")], ["supplier_moq"])
        self.assertNotEqual(control["run_id"], context["run_id"])
        self.assertEqual(json.dumps(control).replace(control["run_id"], "<run>"),
                         json.dumps(context).replace(context["run_id"], "<run>"))
        report = json.loads(out)
        self.assertEqual((report["source"], report["status"], report["requested_model"]),
                         ("openai_responses", "completed", "selected-model"))
        for arm, input_tokens, total in (("control", 81, 98), ("context", 99, 116)):
            result = report["arms"][arm]
            self.assertEqual((result["response_id"], result["response_model"], result["status"]),
                             ("resp_" + arm, "actual-snapshot", "completed"))
            self.assertEqual(result["proposal"]["records"], [])
            self.assertEqual(len(result["proposal"]["cited_records"]), int(arm == "context"))
            self.assertEqual(result["api_usage"], {"input_tokens": input_tokens, "output_tokens": 17,
                                                   "total_tokens": total})
            self.assertEqual(result["simulated_seller_profit_rm"], "40.00")
        self.assertNotIn(KEY, str(requests) + out + err)
        self.assertNotRegex(str(requests) + out + err, r"\b713\b")

    def test_rejected_sellout_range_and_valid_context_both_keep_their_receipts(self):
        for cite_sales, reason in ((True, "not supplied"), (False, "exact observations")):
            with self.subTest(cite_sales=cite_sales):
                calls = []

                def reply(request):
                    body = json.loads(request.content)
                    context = json.loads(body["input"][1]["content"])
                    arm = "control" if not calls else "context"
                    calls.append(arm)
                    data = response(arm, body)
                    if arm == "control":
                        observation = context["observation"]
                        self.assertEqual(observation["demand_type"], "lower_bound")
                        sales_id = observation["id"]
                        record = {"kind": "ordinary_demand", "claim": {"expected_range": [10, 10]},
                                  "evidence": [sales_id], "confidence": "high",
                                  "decision_impact": {"decision": "ordinary_restock", "sku": "A",
                                                      "closing_stock": 0, "proposed_units": 10},
                                  "falsifier": "Later exact sales contradict this range."}
                        proposal = {**PROPOSAL, "records": [record], "cited_records": [sales_id] if cite_sales else []}
                        data["output"][0]["content"][0]["text"] = json.dumps(proposal)
                    return httpx.Response(200, json=data)

                code, out, err = invoke(reply)
                self.assertEqual(calls, ["control", "context"])
                self.assertNotEqual(code, 0)
                self.assertIn(reason, err)
                report = json.loads(out)
                self.assertEqual(report["status"], "failed")
                control, context = report["arms"]["control"], report["arms"]["context"]
                self.assertIn(reason, control["failure_hint"])
                self.assertEqual(control["proposal"]["records"][0]["claim"], {"expected_range": [10, 10]})
                self.assertEqual(len(context["proposal"]["cited_records"]), 1)
                for result, status, acceptance, total in ((control, "failed", "rejected", 98),
                                                           (context, "completed", "accepted", 116)):
                    self.assertEqual((result["response_status"], result["status"], result["proposal_status"]),
                                     ("completed", status, acceptance))
                    self.assertEqual(result["api_usage"]["total_tokens"], total)
                    self.assertEqual(result["simulated_seller_profit_rm"], "40.00")

    def test_incomplete_context_generation_preserves_reported_usage_and_fails_the_pair(self):
        calls = []

        def reply(request):
            calls.append(request)
            arm = "control" if len(calls) == 1 else "context"
            data = response(arm, json.loads(request.content))
            if arm == "context":
                data.update(status="incomplete", incomplete_details={"reason": "max_output_tokens"})
            return httpx.Response(200, json=data)

        code, out, err = invoke(reply)
        self.assertEqual(len(calls), 2)
        self.assertNotEqual(code, 0)
        self.assertIn("incomplete", err.lower())
        report = json.loads(out)
        self.assertEqual(report["status"], "failed")
        self.assertEqual(report["arms"]["control"]["status"], "completed")
        failed = report["arms"]["context"]
        self.assertEqual(failed["api_usage"]["total_tokens"], 116)
        self.assertNotIn("proposal", failed)

    def test_funded_project_errors_sanitize_api_messages_and_stop_after_one_attempt(self):
        for status, code, advice in [(401, "invalid_api_key", "OPENAI_API_KEY"),
                                     (403, "permission_denied", "model"),
                                     (404, "model_not_found", "model"),
                                     (429, "insufficient_quota", "quota"),
                                     (429, "rate_limit_exceeded", "rate limit"),
                                     (400, "untrusted-" + KEY, "HTTP 400")]:
            with self.subTest(status=status, code=code):
                calls = []

                def reject(request):
                    calls.append(request)
                    return httpx.Response(status, json={"error": {"message": "Rejected " + KEY, "code": code}})

                exit_code, out, err = invoke(reject)
                self.assertEqual(len(calls), 1)
                self.assertNotEqual(exit_code, 0)
                self.assertIn(advice, err)
                self.assertNotIn(KEY, out + err)
                report = json.loads(out)
                self.assertEqual(report["status"], "failed")
                result = report["arms"]["control"]
                self.assertIn(advice, result["failure_hint"])
                self.assertEqual(result["http_status"], status)
                if status == 400:
                    self.assertNotIn("api_error_code", result)
                else:
                    self.assertEqual(result["api_error_code"], code)

    def test_success_requires_a_proposal_response_identity_and_actual_token_counts(self):
        for missing in ("proposal", "usage", "model", "id"):
            with self.subTest(missing=missing):
                def reply(request):
                    data = response("control", json.loads(request.content))
                    if missing == "proposal":
                        data["output"][0]["content"][0]["text"] = "{}"
                    else:
                        data.pop(missing)
                    return httpx.Response(200, json=data)

                code, out, err = invoke(reply)
                self.assertNotEqual(code, 0)
                self.assertEqual(json.loads(out)["status"], "failed")
                self.assertIn("control review failed", err)

    def test_unverified_record_or_citation_fails_with_a_reason_and_actual_usage(self):
        for arm in ("control", "context"):
            for fields, reason in (({"records": [{"kind": "invented"}]}, "Record kind"),
                                   ({"cited_records": ["invented@2"]}, "not supplied"),
                                   ({"records": [3]}, "Record")):
                with self.subTest(arm=arm, fields=fields):
                    calls = iter(("control", "context"))

                    def reply(request):
                        current = next(calls)
                        data = response(current, json.loads(request.content))
                        if current == arm:
                            data["output"][0]["content"][0]["text"] = json.dumps({**PROPOSAL, **fields})
                        return httpx.Response(200, json=data)

                    code, out, err = invoke(reply)
                    result = json.loads(out)["arms"][arm]
                    self.assertNotEqual(code, 0)
                    self.assertEqual(result["status"], "failed")
                    self.assertIn(reason, result["failure_hint"])
                    self.assertIn(reason, err)
                    self.assertEqual(result["api_usage"]["total_tokens"], 98 if arm == "control" else 116)
                    self.assertEqual(result["simulated_seller_profit_rm"], "40.00")

    def test_discarded_seller_question_fails_the_smoke(self):
        def reply(request):
            data = response("control", json.loads(request.content))
            data["output"][0]["content"][0]["text"] = json.dumps({**PROPOSAL, "question": "invented"})
            return httpx.Response(200, json=data)

        code, out, err = invoke(reply)
        self.assertNotEqual(code, 0)
        self.assertEqual(json.loads(out)["arms"]["control"]["api_usage"]["total_tokens"], 98)
        self.assertIn("discarded", err)
