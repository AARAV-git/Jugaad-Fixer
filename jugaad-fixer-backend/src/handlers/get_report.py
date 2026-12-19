"""GET /report/{session_id} - shareable technician report for a blocked session."""
from src.db import sessions_repo
from src.handlers import responses
from src.services import report_service


@responses.handle
def lambda_handler(event, context):
    session_id = (event.get("pathParameters") or {}).get("session_id")
    if not session_id:
        raise responses.BadRequest("session_id is required")
    session = sessions_repo.get_session(session_id)
    if session is None:
        raise responses.NotFound("Unknown session_id")
    if session.get("decision") != "block":
        raise responses.NotFound("No technician report: this session was not escalated")
    report = session.get("report") or sessions_repo.save_report(session_id, report_service.build_report(session))["report"]
    return responses.respond(200, report_service.with_image_urls(report))
