public class DemoCalc {
    static class Summary {
        int total;
        double average;
        int highest;
        int atOrAboveTarget;
    }

    static Summary summarizeScores(int[] scores, int targetScore) {
        Summary summary = new Summary();
        summary.highest = scores[0];

        for (int score : scores) {
            summary.total += score;
            if (score > summary.highest) {
                summary.highest = score;
            }
            if (score >= targetScore) {
                summary.atOrAboveTarget++;
            }
        }

        summary.average = (double) summary.total / scores.length;
        return summary;
    }

    public static void main(String[] args) {
        int[] scores = {78, 92, 85, 88, 95};
        int targetScore = 85;
        Summary summary = summarizeScores(scores, targetScore);

        System.out.println("Java score summary");
        System.out.print("Scores: ");
        for (int i = 0; i < scores.length; i++) {
            System.out.print(scores[i]);
            if (i < scores.length - 1) {
                System.out.print(", ");
            }
        }
        System.out.println();
        System.out.println("Total: " + summary.total);
        System.out.printf("Average: %.2f%n", summary.average);
        System.out.println("Highest: " + summary.highest);
        System.out.println("At or above " + targetScore + ": " + summary.atOrAboveTarget);
    }
}
