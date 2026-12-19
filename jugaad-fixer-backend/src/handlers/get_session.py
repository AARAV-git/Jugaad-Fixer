"""GET /sessions/{session_id} - progress + result of a diagnosis (the frontend polls this)."""
from src.db import sessions_repo
from src.handlers import responses


@responses.handle
def lambda_handler(event, context):
    session_id = (event.get("pathParameters") or {}).get("session_id")
    if not session_id:
        raise responses.BadRequest("session_id is required")
    session = sessions_repo.get_session(session_id)
    if session is None:
        raise responses.NotFound("Unknown session_id")
    return responses.respond(200, sessions_repo.public_view(session))
