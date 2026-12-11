package vyom.plans;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.google.gson.Gson;

/**
 * The Catalogue team's answer rule, Java port of python-plans/plan_answers.py. Plain code, no model.
 * The Session 7 lesson in one file: never answer without a record to cite. No record -> NO_RECORD.
 * A question plan data can't answer -> OUT_OF_SCOPE. Two plans match -> an answer, but with low confidence.
 */
public final class PlanAnswers {

    private PlanAnswers() {
    }

    @SuppressWarnings("unchecked")
    private static final List<Map<String, Object>> TARIFFS = load();

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> load() {
        Path file = Path.of(System.getProperty("plans.file", "../data/plans.json"));
        try {
            Map<String, Object> root = new Gson().fromJson(Files.readString(file), Map.class);
            List<Map<String, Object>> out = new ArrayList<>();
            for (Map<String, Object> p : (List<Map<String, Object>>) root.get("plans")) {
                if ("prepaid".equals(p.get("category")) || "postpaid".equals(p.get("category"))) {
                    out.add(p);
                }
            }
            return out;
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read " + file.toAbsolutePath(), e);
        }
    }

    // The Session 7 scope guard: questions plan data can't answer, however good a citation looks.
    private static final String[][] SCOPE = {
        {"\\b(jio|airtel|vi|bsnl)\\b", "Compares with another operator: plan data covers Vyom only."},
        {"\\bwill (the|it|they|there|prices?)\\b|\\bgo(ing)? up\\b|\\bnext (week|month|year)\\b", "Asks about the future: plan data covers current plans only."},
        {"\\b(best|better|recommend|should (i|they|the customer))\\b", "Asks for advice: the agent decides, the panel gives facts."},
        {"\\b(bill|account|balance|charged|refund)\\b", "Asks about the customer's own account: that needs the billing system."},
    };

    // Which field the question asks about, first match wins. Default: the plan's data allowance.
    private static final String[][] FIELDS = {
        {"\\bafter\\b", "data.after", "after the daily data"},
        {"per day|a day|daily", "data.perDayGB", "GB a day"},
        {"monthly|a month|per month", "data.monthlyGB", "GB a month"},
        {"how long|valid|validity", "validityDays", "days"},
        {"\\b5g\\b", "fiveG", "5G"},
        {"price|cost", "priceINR", "rupees"},
    };

    @SuppressWarnings("unchecked")
    private static Object value(Map<String, Object> plan, String path) {
        Object v = plan;
        for (String part : path.split("\\.")) {
            if (!(v instanceof Map<?, ?> m) || !m.containsKey(part)) {
                return null;
            }
            v = ((Map<String, Object>) m).get(part);
        }
        return v;
    }

    /** Gson reads every JSON number as a double: print 2.0 as 2 and 1.5 as 1.5, like Python's :g. */
    private static String num(Object v) {
        if (v instanceof Double d && d == Math.rint(d)) {
            return String.valueOf(d.longValue());
        }
        return String.valueOf(v);
    }

    private static Object jsonNumber(Object v) {
        return v instanceof Double d && d == Math.rint(d) ? (Object) d.longValue() : v;
    }

    /** Structured lookup, not search: a plan matches on its id, its full name, or its price (and prepaid/postpaid). */
    private static List<Map<String, Object>> retrieve(String q) {
        Set<Long> numbers = new LinkedHashSet<>();
        Matcher m = Pattern.compile("\\d+").matcher(q.replace(",", ""));
        while (m.find()) {
            numbers.add(Long.parseLong(m.group()));
        }
        String category = q.contains("prepaid") ? "prepaid" : q.contains("postpaid") ? "postpaid" : null;
        List<Map<String, Object>> found = new ArrayList<>();
        for (Map<String, Object> p : TARIFFS) {
            String id = ((String) p.get("id")).toLowerCase();
            String name = ((String) p.get("name")).toLowerCase();
            long price = ((Double) p.get("priceINR")).longValue();
            if (q.contains(id) || q.contains(name)) {
                found.add(p);
            } else if (numbers.contains(price) && (category == null || category.equals(p.get("category")))) {
                found.add(p);
            }
        }
        return found;
    }

    private static String sentence(Map<String, Object> plan, String field, String unit) {
        Object v = value(plan, field);
        if (v == null && field.equals("data.perDayGB")) {   // postpaid plans count data by the month
            field = "data.monthlyGB";
            unit = "GB a month";
            v = value(plan, field);
        }
        if (v == null) {
            return "";
        }
        String name = (String) plan.get("name");
        return switch (field) {
            case "fiveG" -> name + (Boolean.TRUE.equals(v) ? " includes" : " does not include") + " 5G.";
            case "data.after" -> "After the daily data, " + name + " runs at " + v + ".";
            case "validityDays" -> name + " is valid for " + num(v) + " days.";
            case "priceINR" -> name + " costs ₹" + num(v) + ".";
            default -> name + " gives " + num(v) + " " + unit + ".";
        };
    }

    /** The result as a JSON-ready map: {outcome, text, citations, confidence} or {outcome, reason}. */
    public static Map<String, Object> answer(String question) {
        String q = question.toLowerCase();
        for (String[] s : SCOPE) {
            if (Pattern.compile(s[0]).matcher(q).find()) {
                return Map.of("outcome", "OUT_OF_SCOPE", "reason", s[1]);
            }
        }
        List<Map<String, Object>> plans = retrieve(q);
        if (plans.isEmpty()) {
            return Map.of("outcome", "NO_RECORD", "reason", "No plan record matches this question, so there is nothing to cite. The panel shows nothing rather than guess.");
        }
        String field = "data.perDayGB";
        String unit = "GB a day";
        for (String[] f : FIELDS) {
            if (Pattern.compile(f[0]).matcher(q).find()) {
                field = f[1];
                unit = f[2];
                break;
            }
        }
        List<String> sentences = new ArrayList<>();
        List<Map<String, Object>> citations = new ArrayList<>();
        for (Map<String, Object> plan : plans) {
            String text = sentence(plan, field, unit);
            if (text.isEmpty()) {
                continue;
            }
            sentences.add(text);
            String used = value(plan, field) != null ? field : "data.monthlyGB";
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("recordId", plan.get("id"));
            c.put("version", jsonNumber(plan.get("version")));
            c.put("field", used);
            c.put("value", jsonNumber(value(plan, used)));
            citations.add(c);
        }
        if (citations.isEmpty()) {
            return Map.of("outcome", "NO_RECORD", "reason", plans.get(0).get("id") + " has no " + field + ", so there is nothing to cite.");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("outcome", "ANSWER");
        if (citations.size() > 1) {
            out.put("text", "Two plans match: " + String.join(" ", sentences));
            out.put("citations", citations);
            out.put("confidence", 0.55);
            out.put("note", "Ambiguous: ask which plan the customer has.");
        } else {
            out.put("text", sentences.get(0));
            out.put("citations", citations);
            out.put("confidence", 0.9);
        }
        return out;
    }
}
