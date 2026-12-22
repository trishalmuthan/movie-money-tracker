"""Request field types that several endpoints share."""

from typing import Annotated

from pydantic import StringConstraints

Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
