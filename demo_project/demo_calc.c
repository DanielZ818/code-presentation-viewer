#include <stdio.h>

typedef struct {
    int total;
    double average;
    int highest;
    int at_or_above_target;
} Summary;

Summary summarize_scores(const int scores[], int length, int target_score) {
    Summary summary = {0, 0.0, scores[0], 0};

    for (int i = 0; i < length; i++) {
        summary.total += scores[i];
        if (scores[i] > summary.highest) {
            summary.highest = scores[i];
        }
        if (scores[i] >= target_score) {
            summary.at_or_above_target++;
        }
    }

    summary.average = (double)summary.total / length;
    return summary;
}

int main(void) {
    int scores[] = {78, 92, 85, 88, 95};
    int length = (int)(sizeof(scores) / sizeof(scores[0]));
    int target_score = 85;
    Summary summary = summarize_scores(scores, length, target_score);

    printf("C score summary\n");
    printf("Scores: ");
    for (int i = 0; i < length; i++) {
        printf("%d", scores[i]);
        if (i < length - 1) {
            printf(", ");
        }
    }
    printf("\n");
    printf("Total: %d\n", summary.total);
    printf("Average: %.2f\n", summary.average);
    printf("Highest: %d\n", summary.highest);
    printf("At or above %d: %d\n", target_score, summary.at_or_above_target);

    return 0;
}
