"""HTTP routes, one router per domain. They only read the request, call a service
(app/services) and shape the response; errors are mapped to status codes in main.py."""
