"""
Branch-scoping helpers (CLAUDE.md rule 1).

Every view MUST call events_for(user) instead of Event.objects.filter(...) directly.
Return 404, not 403, when a user may not see a resource.
"""
from .models import Branch, Event, UserBranch


def branch_ids_for(user):
    """
    Returns a list of Branch PKs the user is allowed to see.

    - super_admin  → all active branches
    - owner        → all branches of the user's client (active ones)
    - manager      → only the branches explicitly linked via UserBranch
    """
    if user.role == "super_admin":
        return list(Branch.objects.filter(is_active=True).values_list("pk", flat=True))

    if user.role == "owner":
        return list(
            Branch.objects.filter(client=user.client, is_active=True).values_list("pk", flat=True)
        )

    # manager
    return list(
        UserBranch.objects.filter(user=user).values_list("branch_id", flat=True)
    )


def events_for(user):
    """
    Returns an Event queryset scoped to the user's branches.
    Use .get(event_id=...) on the result to enforce 404 for wrong-branch events.
    """
    return Event.objects.filter(branch_id__in=branch_ids_for(user))
