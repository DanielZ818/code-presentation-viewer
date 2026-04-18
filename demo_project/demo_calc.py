scores = [78, 92, 85, 88, 95]
target_score = 85


def summarize_scores(values, target):
    total = sum(values)
    average = total / len(values)
    highest = max(values)
    at_or_above_target = sum(1 for value in values if value >= target)

    return {
        "total": total,
        "average": average,
        "highest": highest,
        "at_or_above_target": at_or_above_target,
    }


summary = summarize_scores(scores, target_score)

print("Python score summary")
print(f"Scores: {scores}")
print(f"Total: {summary['total']}")
print(f"Average: {summary['average']:.2f}")
print(f"Highest: {summary['highest']}")
print(f"At or above {target_score}: {summary['at_or_above_target']}")
