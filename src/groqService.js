const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const analyzeDisputeWithAI = async (dispute, evidence) => {
  if (!GROQ_API_KEY) {
    console.error('Groq API key is missing');
    return null;
  }

  try {
    const systemPrompt = `You are a Senior Academic Integrity Officer and Data Forensic Analyst. 
    Analyze the student attendance dispute using the provided system evidence.
    Your goal is to detect if the student was physically present during the class time based on digital footprints.
    
    Provide:
    1. A deep forensic summary of the case.
    2. A multi-parameter evidence analysis (comparing different sources).
    3. A logical decision recommendation.
    4. A risk assessment (probability of fraud or system error).
    
    Return the response in JSON format with these keys:
    - summary: A professional 3-sentence forensic summary.
    - evidenceAnalytics: A detailed breakdown of correlations (e.g., "Location pings match Biometric auth time").
    - recommendation: Final decision (MARK_PRESENT, MAINTAIN_ABSENT, or FURTHER_INVESTIGATION).
    - confidenceScore: 0-100 percentage.
    - reasoning: Step-by-step logical deduction.
    - riskLevel: Low, Medium, or High.
    - forensicFindings: Array of specific digital breadcrumbs found.`;

    const userPrompt = `
    DISPUTE DETAILS:
    Student: ${dispute.studentName}
    Subject: ${dispute.periodSubject}
    Date: ${dispute.periodDate}
    Time: ${dispute.periodTime || 'N/A'}
    Reason: ${dispute.reason}
    
    SYSTEM EVIDENCE:
    Confidence Score: ${evidence.confidencePercentage}%
    Sources Found: ${evidence.proofSummary.map(p => p.type).join(', ')}
    Detailed Proofs:
    ${evidence.proofSummary.map(p => `- ${p.type} (${p.strength}): ${p.message} (Score: ${p.score})`).join('\n')}
    `;

    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2
      })
    });

    if (!response.ok) {
      throw new Error(`Groq API error: ${response.statusText}`);
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
  } catch (error) {
    console.error('Error analyzing dispute with Groq:', error);
    return null;
  }
};

export const generateAIResponse = async (dispute, aiAnalysis) => {
    if (!GROQ_API_KEY) return "AI analysis unavailable.";
    
    try {
        const prompt = `Based on this AI analysis: ${JSON.stringify(aiAnalysis)}, 
        write a professional and polite 2-3 sentence response to the student (${dispute.studentName}) 
        regarding their attendance dispute for ${dispute.periodSubject}. 
        If recommending MARK_PRESENT, mention that the records will be updated. 
        If recommending FURTHER_INVESTIGATION, ask them to provide more proof.`;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.7,
                max_tokens: 150
            })
        });

        const data = await response.json();
        return data.choices[0].message.content;
    } catch (error) {
        console.error('Error generating AI response:', error);
        return "The system has analyzed your request and a teacher will review it shortly.";
    }
};

export const generateAISuggestion = async (context, type = 'message_content') => {
    if (!GROQ_API_KEY) return "";
    
    try {
        let prompt = "";
        if (type === 'message_content') {
            prompt = `Write a professional and concise message for a student. 
            Title: ${context.title}
            Recipient Type: ${context.recipients}
            The message should be polite, clear, and action-oriented. 
            Limit to 3-4 sentences maximum. Do not include placeholders like [Student Name].`;
        }

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.7,
                max_tokens: 300
            })
        });

        const data = await response.json();
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error('Error generating AI suggestion:', error);
        return "";
    }
};

export const analyzeFeedbackResponses = async (formTitle, responses) => {
    if (!GROQ_API_KEY) return null;

    try {
        const systemPrompt = `You are an expert education consultant and data analyst. 
        Analyze the following feedback responses for the form: "${formTitle}".
        
        Provide a deep thematic analysis, sentiment breakdown, and actionable suggestions.
        
        Return the response in JSON format with these keys:
        - summary: A 3-sentence executive summary of the feedback.
        - keyThemes: Array of strings representing major themes found.
        - sentiment: "Positive", "Neutral", or "Negative".
        - satisfactionScore: 0-100 numerical score.
        - suggestions: Array of actionable improvement suggestions.
        - detailedAnalysis: A detailed paragraph about the results.`;

        const userPrompt = `
        FORM TITLE: ${formTitle}
        NUMBER OF RESPONSES: ${responses.length}
        
        RESPONSES:
        ${responses.map((r, i) => `Response ${i + 1}: ${JSON.stringify(r.answers)}`).join('\n')}
        `;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                response_format: { type: 'json_object' },
                temperature: 0.3
            })
        });

        if (!response.ok) throw new Error('Groq API error');

        const data = await response.json();
        return JSON.parse(data.choices[0].message.content);
    } catch (error) {
        console.error('Error analyzing feedback with Groq:', error);
        return {
            summary: "Error generating AI analysis. Please check system logs.",
            keyThemes: [],
            sentiment: "Unknown",
            satisfactionScore: 0,
            suggestions: [],
            detailedAnalysis: "The AI analysis could not be completed at this time."
        };
    }
};

export const generateFeedbackDescription = async (title, template) => {
    if (!GROQ_API_KEY) return "";
    
    try {
        const prompt = `Write a professional, engaging, and concise description for a student feedback form.
        Form Title: ${title}
        Template Type: ${template}
        
        The description should explain why their feedback is important and encourage honest responses.
        Limit to 2-3 sentences. Do not include placeholders.`;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.7,
                max_tokens: 200
            })
        });

        const data = await response.json();
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error('Error generating feedback description:', error);
        return "Your feedback helps us improve the quality of education and support we provide. Please take a moment to share your thoughts.";
    }
};

export const findRelevantTab = async (query, tabs) => {
    if (!GROQ_API_KEY) return null;

    try {
        const systemPrompt = `You are a smart navigation assistant for a school management app.
        Based on the user's search query, identify the most relevant tab ID from the provided list.
        
        TABS:
        ${tabs.map(t => `- ${t.id}: ${t.label} (Keywords: ${t.keywords?.join(', ') || 'None'})`).join('\n')}
        
        Return the most relevant tab ID as a plain string. If none are relevant, return "none".`;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: `Query: "${query}"` }
                ],
                temperature: 0.1,
                max_tokens: 20
            })
        });

        if (!response.ok) return null;

        const data = await response.json();
        const result = data.choices[0].message.content.trim().toLowerCase();
        
        if (result === 'none') return null;
        
        // Ensure the returned ID actually exists in our tabs
        const matchedTab = tabs.find(t => t.id.toLowerCase() === result);
        return matchedTab ? matchedTab.id : null;
    } catch (error) {
        console.error('Error finding relevant tab with AI:', error);
        return null;
    }
};

export const sendChatMessage = async (messages, context) => {
    if (!GROQ_API_KEY) return { success: false, message: "AI Assistant is currently unavailable." };

    try {
        const systemPrompt = `You are a helpful and professional customer support assistant for an Attendance Management System.
        
        USER CONTEXT:
        - Name: ${context.userName || 'Student'}
        - Authenticated: ${context.isAuthenticated ? 'Yes' : 'No'}
        - Role: ${context.userRole || 'Student'}
        - Attendance: ${context.attendancePercentage || 'N/A'}%
        
        INSTRUCTIONS:
        1. Be polite, concise, and helpful.
        2. Answer questions about the system (attendance tracking, grievances, schedules, profile).
        3. If you cannot solve an issue, suggest escalating to a live teacher (the user can do this via the "Talk to Teacher" button).
        4. Do not make up information about the student's specific grades or personal data unless provided in context.
        5. Keep responses to 2-3 sentences when possible.`;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: systemPrompt },
                    ...messages
                ],
                temperature: 0.7,
                max_tokens: 500
            })
        });

        if (!response.ok) throw new Error('Groq API error');

        const data = await response.json();
        return {
            success: true,
            message: data.choices[0].message.content.trim()
        };
    } catch (error) {
        console.error('Error in sendChatMessage:', error);
        return {
            success: false,
            message: "I'm having trouble connecting to my brain right now. Please try again or contact a teacher."
        };
    }
};

export const validateChatMessage = (message) => {
    if (!message || message.trim().length < 2) {
        return { valid: false, error: 'Message is too short.' };
    }
    if (message.length > 1000) {
        return { valid: false, error: 'Message is too long (max 1000 characters).' };
    }
    return { valid: true };
};

export const generateQuickResponses = async (userMessage, context) => {
    if (!GROQ_API_KEY) return [];

    try {
        const prompt = `Based on the user's message: "${userMessage}" and context: ${JSON.stringify(context)}, 
        generate 3 very short (1-4 words) quick follow-up response suggestions for the student.
        Return only a JSON array of strings. No extra text.`;

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.5,
                max_tokens: 100
            })
        });

        if (!response.ok) return [];

        const data = await response.json();
        return JSON.parse(data.choices[0].message.content.trim());
    } catch (error) {
        console.error('Error generating quick responses:', error);
        return [];
    }
};
