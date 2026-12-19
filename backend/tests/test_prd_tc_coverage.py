import re

import pytest

from app import validation as validation_module
from app.curriculum import load_demo_curriculum

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+|\n+")
_NEGATED_OFFICIAL_RE = re.compile(r"\bnot\s+(?:an?\s+)?official\b", re.IGNORECASE)
_NEGATED_GUARANTEE_RE = re.compile(
    r"\b(?:not|never|no|cannot|can't)\s+(?:be\s+|been\s+)?"
    r"(?:guarantee\w*|confirmed\s+to\s+run|definitely\s+run)\b",
    re.IGNORECASE,
)
_UNCONDITIONAL_RUN_RE = re.compile(
    r"\b(will\s+run|guarantee\w*|definitely|confirmed\s+to\s+run)\b",
    re.IGNORECASE,
)
_AVAILABILITY_TOPIC_RE = re.compile(r"\b(availab\w*|offer\w*)\b", re.IGNORECASE)
_CONDITIONAL_AVAILABILITY_RE = re.compile(
    r"\b("
    r"assum\w*"
    r"|unverified"
    r"|not\s+(?:been\s+)?(?:confirm\w*|verif\w*|guarantee\w*)"
    r"|confirm\s+with"
    r"|verify\s+with"
    r")\b",
    re.IGNORECASE,
)


def _assert_no_official_or_guarantee_claim(message: str) -> None:
    stripped_official = _NEGATED_OFFICIAL_RE.sub("", message)
    assert "official" not in stripped_official.lower(), f"Unexpected official claim: {message!r}"
    stripped_guarantee = _NEGATED_GUARANTEE_RE.sub("", message)
    assert not _UNCONDITIONAL_RUN_RE.search(stripped_guarantee), (
        f"Unexpected unconditional availability claim: {message!r}"
    )


def _assert_conditional_offering_message(message: str) -> None:
    _assert_no_official_or_guarantee_claim(message)
    sentences = [part.strip() for part in _SENTENCE_SPLIT_RE.split(message.strip()) if part.strip()]
    availability_sentences = [s for s in sentences if _AVAILABILITY_TOPIC_RE.search(s)]
    assert availability_sentences, (
        f"OFFERINGS message must explicitly reference availability or offerings: {message!r}"
    )
    for sentence in availability_sentences:
        assert _CONDITIONAL_AVAILABILITY_RE.search(sentence), (
            f"Availability sentence must carry conditional framing: {sentence!r}"
        )


def test_tc05_missing_offering_verification_is_conditionally_labelled(client):
    headers = {"X-Workspace-ID": "tc05-unverified-offering"}
    curriculum = load_demo_curriculum().model_dump()
    curriculum["name"] = "Example university | Unverified offerings"
    curriculum["source"] = "Student-pasted course table"
    curriculum["graduation_credits"] = None
    curriculum["courses"] = [
        {
            "code": "CS101",
            "name": "Foundations",
            "credits": 3,
            "recommended_term": 1,
            "prerequisites": [],
        },
        {
            "code": "CS201",
            "name": "Systems",
            "credits": 3,
            "recommended_term": 2,
            "prerequisites": ["CS101"],
        },
    ]

    imported = client.post(
        "/api/v1/workspace/import",
        headers=headers,
        json={"alias": "Offering Check", "current_term": 1, "curriculum": curriculum},
    )
    assert imported.status_code == 201, imported.text
    workspace = imported.json()

    assert workspace["curriculum"]["status"] == "user_supplied"
    disclaimer = workspace["curriculum"]["disclaimer"]
    assert "verify" in disclaimer.lower()
    _assert_no_official_or_guarantee_claim(disclaimer)

    validation = workspace["plans"][0]["validation"]
    assert validation["status"] == "valid_under_assumptions"
    assert validation["findings"] == []

    assumption_by_code = {item["code"]: item["message"] for item in validation["assumption_items"]}
    assert {"DISCLAIMER", "RULE_SOURCE", "OFFERINGS"} <= set(assumption_by_code)
    _assert_conditional_offering_message(assumption_by_code["OFFERINGS"])

    advisor_by_code = {item["code"]: item["message"] for item in validation["advisor_items"]}
    assert "ACCURACY" in advisor_by_code
    assert "offerings" in advisor_by_code["ACCURACY"].lower()
    assert "accurate" in advisor_by_code["ACCURACY"].lower()

    for text in validation["assumptions"]:
        _assert_no_official_or_guarantee_claim(text)


def test_tc05_offering_assertion_rejects_unconditional_claims_and_accepts_conditional_phrasing():
    _assert_conditional_offering_message(
        "Offerings are not an official schedule; confirm with your advisor."
    )
    _assert_conditional_offering_message(
        "Course availability is assumed until verified with your university."
    )
    _assert_conditional_offering_message(
        "Course offerings are not guaranteed to run; confirm with your university."
    )

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message(
            "All courses will run on the listed calendar. Transfer credit is not modeled."
        )

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message(
            "Offerings follow the stated odd/even calendar. Transfer credit is not modeled."
        )

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message(
            "Offerings follow the stated odd/even calendar. Confirm with your advisor."
        )

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message("All courses are guaranteed to run.")

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message("All courses run on the listed calendar.")

    with pytest.raises(AssertionError):
        _assert_conditional_offering_message("Official university offering schedule.")


def test_tc05_rejects_mutated_unconditional_offerings_message(client, monkeypatch):
    original = validation_module.assumption_items

    mutated_message = "All courses will run on the listed calendar. Transfer credit is not modeled."

    def mutated_assumption_items(curriculum, profile, gpa):
        items = original(curriculum, profile, gpa)
        return [
            {**item, "message": mutated_message} if item["code"] == "OFFERINGS" else item
            for item in items
        ]

    monkeypatch.setattr(validation_module, "assumption_items", mutated_assumption_items)
    with pytest.raises(AssertionError):
        test_tc05_missing_offering_verification_is_conditionally_labelled(client)
