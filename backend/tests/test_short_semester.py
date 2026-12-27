"""Short semesters and the package system: calendar, limits, and recovery options."""

from types import SimpleNamespace

import pytest

from app.curriculum import Curriculum
from app.routes import default_assignments
from app.solver import solve_plans
from app.validation import validate_plan


def course(code, term, offered, prerequisites=(), credits=3):
    return {
        "code": code,
        "name": f"Course {code}",
        "credits": credits,
        "recommended_term": term,
        "prerequisites": list(prerequisites),
        "offered_terms": offered,
    }


# Terms: 1, 2, short 1 (term 3), semester 3 (term 4), semester 4 (term 5), short 2 (term 6).
COURSES = [
    course("A1", 1, [1]),
    course("A2", 1, [1, 2]),
    course("B1", 2, [0]),
    course("S1", 3, [2]),
    course("C1", 4, [1], ["A2"]),
    course("D1", 5, [0]),
    course("S2", 6, [2]),
]


def curriculum(**changes):
    values = {
        "id": "short",
        "name": "Short semester program",
        "version": "1",
        "status": "user_supplied",
        "disclaimer": "Test",
        "credit_cap": 24,
        "short_terms": [3, 6],
        "short_credit_cap": 6,
        "target_terms": 6,
        "max_terms": 12,
        "courses": COURSES,
    }
    return Curriculum(**(values | changes))


def profile(**changes):
    values = {
        "current_term": 1,
        "completed": [],
        "last_gpa": None,
        "revision": 1,
        "goals": [],
        "time_budget": None,
    }
    return SimpleNamespace(**(values | changes))


def plan(source, student, **changes):
    values = {
        "assignments": default_assignments(source, student.completed, student.current_term),
        "failed": [],
        "pinned": [],
        "horizon": 8,
        "credit_cap": 24,
        "expected_gpa": None,
        "revision": 1,
    }
    return SimpleNamespace(**(values | changes))


def test_parity_counts_regular_semesters_only():
    source = curriculum()
    assert [source.season(term) for term in range(1, 9)] == [1, 0, 2, 1, 0, 2, 1, 0]
    # Without short semesters nothing changes.
    plain = curriculum(short_terms=[], courses=[course("A1", 1, [1])])
    assert [plain.season(term) for term in range(1, 5)] == [1, 0, 1, 0]


def test_recommended_plan_is_valid_and_short_semesters_use_their_own_limit():
    source, student = curriculum(), profile()
    result = validate_plan(source, student, plan(source, student))
    assert result["findings"] == []
    assert result["caps"][3] == 6
    assert result["cap_details"][3]["code"] == "SHORT_TERM"
    assert result["caps"][4] == 24


def test_a_regular_course_cannot_go_into_a_short_semester():
    source, student = curriculum(), profile()
    draft = plan(source, student)
    draft.assignments["D1"] = 6
    finding = validate_plan(source, student, draft)["findings"][0]
    assert finding["code"] == "OFFERING"
    assert finding["params"]["parity"] == "even"


def test_a_failed_course_is_retaken_in_the_short_semester_that_offers_it():
    source = curriculum(course_system="package")
    student = profile()
    draft = plan(source, student, failed=["A2"])
    result = solve_plans(source, student, draft)
    assert result["status"] == "feasible"
    best = result["alternatives"][0]
    assert best["assignments"]["A2"] == 3
    assert best["assignments"]["C1"] == 4
    assert best["validation"]["completion_term"] == 6


def test_the_package_system_never_takes_a_course_early():
    student = profile()
    free = [course(f"X{term}", term, [0, 1]) for term in range(1, 5)]
    packaged = curriculum(short_terms=[], courses=free, course_system="package")
    open_choice = curriculum(short_terms=[], courses=free)

    def finish(source):
        result = solve_plans(source, student, plan(source, student))
        return result["alternatives"][0]["validation"]["completion_term"]

    assert finish(open_choice) == 1
    assert finish(packaged) == 4


def test_the_ips_rule_skips_a_short_semester():
    source = curriculum(gpa_credit_rules=[{"min_gpa": 0, "max_credits": 12}])
    student = profile(current_term=3, completed=["A1", "A2", "B1"], last_gpa=2.0)
    caps = validate_plan(source, student, plan(source, student))["caps"]
    assert (caps[3], caps[4], caps[5]) == (6, 12, 24)


@pytest.mark.parametrize("terms", [[1], [6, 3], [3, 3], [13]])
def test_invalid_short_semesters_are_rejected(terms):
    with pytest.raises(ValueError):
        curriculum(short_terms=terms)


def test_a_short_only_course_needs_a_short_semester():
    with pytest.raises(ValueError):
        curriculum(short_terms=[])


def test_a_course_with_no_later_offering_is_left_for_the_student():
    source = curriculum()
    assert default_assignments(source, [], 7)["S1"] is None


def test_adding_a_short_semester_keeps_every_semester_in_place():
    old, new = curriculum(short_terms=[], courses=[course("A1", 1, [1])]), curriculum()
    # Semesters 2, 3, and 5 stay semesters 2, 3, and 5 around the new short ones.
    assert [old.term_in(new, term) for term in (2, 3, 5)] == [2, 4, 7]
    assert [new.term_in(old, term) for term in (2, 4, 7)] == [2, 3, 5]
    # A removed short semester moves to the next regular one.
    assert new.term_in(old, 3) == 3
    assert new.term_in(new, 6) == 6


def test_editing_the_calendar_moves_saved_plans_and_goals(client):
    source = curriculum(short_terms=[], courses=[c for c in COURSES if c["code"][0] != "S"])
    body = {
        "alias": "Calendar student",
        "current_term": 3,
        "completed": ["A1", "A2", "B1"],
        "goals": [
            {"title": "Work", "kind": "work", "start_term": 3, "end_term": 5, "weekly_hours": 5}
        ],
        "curriculum": source.model_dump(),
    }
    created = client.post("/api/v1/workspace/import", json=body)
    assert created.status_code < 300, created.text
    before = client.get("/api/v1/workspace").json()
    edited = source.model_dump() | {"short_terms": [3, 6]}
    response = client.patch(
        "/api/v1/curriculum",
        json={"revision": before["profile"]["revision"], "curriculum": edited},
    )
    assert response.status_code == 200, response.text
    after = response.json()
    assert after["profile"]["current_term"] == 4
    goal = after["profile"]["goals"][0]
    assert (goal["start_term"], goal["end_term"]) == (4, 7)
    old_plan, new_plan = before["plans"][0], after["plans"][0]
    assert old_plan["assignments"]["C1"] == 5
    assert new_plan["assignments"]["C1"] == 7
    assert new_plan["revision"] == old_plan["revision"] + 1
