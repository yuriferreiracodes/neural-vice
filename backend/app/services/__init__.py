"""Business logic, one service per domain. Routers (app/routers) only translate HTTP;
services do the work and talk to MySQL directly (db.connection), with no repository
layer in between. Routers get them with FastAPI's Depends().
"""


class NotFoundError(Exception):
    """What was asked for does not exist. Answered as 404 {"detail": message} (main.py)."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message
